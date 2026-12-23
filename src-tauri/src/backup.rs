//! NFR-05 (plan F6, G6): restoring a backup. The export itself is one
//! `VACUUM INTO` from the frontend (src/db/backup.ts).
//!
//! Files are never swapped under the open pool: `prepare` checks a copy and
//! leaves it as PENDING, the app restarts and `apply_pending` swaps it in
//! before anything opens the database. The replaced database is kept.
use sqlx::{Connection, SqliteConnection, sqlite::SqliteConnectOptions};
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::{Duration, UNIX_EPOCH},
};
use tauri_plugin_sql::Migration;

const LIVE: &str = "life-os.db";
const CANDIDATE: &str = "life-os-restore-check.db";
const PENDING: &str = "life-os-restore-pending.db";

/// Why a file cannot be restored; the frontend has a message for each code.
#[derive(Debug, PartialEq)]
pub enum Refusal {
    /// Not a Life OS database.
    NotBackup,
    /// Made by a newer version of the app.
    Newer,
    /// The content is damaged.
    Damaged,
    /// The database that is open right now.
    Current,
    /// Reading or writing the files failed.
    Failed,
}

impl Refusal {
    pub fn code(&self) -> &'static str {
        match self {
            Refusal::NotBackup => "not_backup",
            Refusal::Newer => "newer",
            Refusal::Damaged => "damaged",
            Refusal::Current => "current",
            Refusal::Failed => "failed",
        }
    }
}

/// The migration as sqlx sees it, with the checksum it stores in the DB.
fn as_sqlx(m: Migration) -> sqlx::migrate::Migration {
    sqlx::migrate::Migration::new(
        m.version,
        m.description.into(),
        sqlx::migrate::MigrationType::ReversibleUp,
        m.sql.into(),
        false,
    )
}

/// SQLite keeps the write-ahead log and its index next to the database.
fn beside(db: &Path, suffix: &str) -> PathBuf {
    let mut name = db.as_os_str().to_owned();
    name.push(suffix);
    name.into()
}

/// Everything that belongs to a database file; the file itself goes last, so
/// an interrupted swap never leaves it without its log.
const FILES: [&str; 4] = ["-wal", "-shm", "-journal", ""];

/// Content only: `fs::copy` would also copy a read-only flag.
fn copy(from: &Path, to: &Path) -> io::Result<()> {
    io::copy(&mut fs::File::open(from)?, &mut fs::File::create(to)?)?;
    Ok(())
}

/// An antivirus on Windows may hold a file for a moment.
fn rename(from: &Path, to: &Path) -> io::Result<()> {
    for _ in 0..4 {
        if fs::rename(from, to).is_ok() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    fs::rename(from, to)
}

fn remove_db(db: &Path) {
    for suffix in FILES {
        let _ = fs::remove_file(beside(db, suffix));
    }
}

/// Checks a copy of `source` and leaves it ready for the next start.
pub async fn prepare(dir: &Path, source: &Path, known: Vec<Migration>) -> Result<(), Refusal> {
    let live = dir.join(LIVE);
    let real_source = fs::canonicalize(source).map_err(|_| Refusal::Failed)?;
    if fs::canonicalize(&live).is_ok_and(|live| live == real_source) {
        return Err(Refusal::Current);
    }
    let candidate = dir.join(CANDIDATE);
    remove_db(&candidate); // from an attempt that crashed
    let result = async {
        copy(&real_source, &candidate).map_err(|_| Refusal::Failed)?;
        // A plain copy of a DB (e.g. after a crash) may need its log or journal.
        for suffix in ["-wal", "-journal"] {
            let log = beside(&real_source, suffix);
            if log.exists() {
                copy(&log, &beside(&candidate, suffix)).map_err(|_| Refusal::Failed)?;
            }
        }
        check(&candidate, known).await?;
        keep_pin(&live, &candidate)
            .await
            .map_err(|_| Refusal::Failed)?;
        fs::rename(&candidate, dir.join(PENDING)).map_err(|_| Refusal::Failed)
    }
    .await;
    if result.is_err() {
        remove_db(&candidate);
    }
    result
}

/// The connection is closed also after a refusal: a dropped one lets the file
/// go a moment later, and Windows does not delete a file that is still open.
async fn check(candidate: &Path, known: Vec<Migration>) -> Result<(), Refusal> {
    let options = SqliteConnectOptions::new().filename(candidate);
    let mut db = SqliteConnection::connect_with(&options)
        .await
        .map_err(|_| Refusal::NotBackup)?;
    let result = inspect(&mut db, known).await;
    let closed = db.close().await.map_err(|_| Refusal::Failed);
    result.and(closed)
}

async fn inspect(db: &mut SqliteConnection, known: Vec<Migration>) -> Result<(), Refusal> {
    // Only a DB made by this app has its migrations, byte for byte.
    let applied: Vec<(i64, bool, Vec<u8>)> =
        sqlx::query_as("SELECT version, success, checksum FROM _sqlx_migrations ORDER BY version")
            .fetch_all(&mut *db)
            .await
            .map_err(|_| Refusal::NotBackup)?;
    let known: Vec<_> = known.into_iter().map(as_sqlx).collect();
    let newest = known.last().map_or(0, |m| m.version);
    if applied.iter().any(|(version, ..)| *version > newest) {
        return Err(Refusal::Newer);
    }
    let ours = applied
        .iter()
        .zip(&known)
        .all(|((version, success, checksum), m)| {
            *version == m.version && *success && checksum.as_slice() == &*m.checksum
        });
    if applied.is_empty() || !ours {
        return Err(Refusal::NotBackup);
    }
    let healthy: String = sqlx::query_scalar("PRAGMA integrity_check(1)")
        .fetch_one(&mut *db)
        .await
        .map_err(|_| Refusal::Damaged)?;
    let orphans = sqlx::query("PRAGMA foreign_key_check")
        .fetch_all(&mut *db)
        .await
        .map_err(|_| Refusal::Damaged)?;
    if healthy != "ok" || !orphans.is_empty() {
        return Err(Refusal::Damaged);
    }
    Ok(())
}

/// None also when the live database is damaged: restoring is the way out then.
async fn current_pin(live: &Path) -> Option<String> {
    let options = SqliteConnectOptions::new().filename(live).read_only(true);
    let mut db = SqliteConnection::connect_with(&options).await.ok()?;
    let pin = sqlx::query_scalar("SELECT value FROM settings WHERE key = 'pin_hash'")
        .fetch_optional(&mut db)
        .await;
    let _ = db.close().await;
    pin.ok()?
}

/// G7: an old, forgotten PIN from the backup must not lock the user out.
async fn keep_pin(live: &Path, candidate: &Path) -> sqlx::Result<()> {
    let pin = current_pin(live).await;
    let options = SqliteConnectOptions::new().filename(candidate);
    let mut db = SqliteConnection::connect_with(&options).await?;
    let result = write_pin(&mut db, pin).await;
    let closed = db.close().await; // always, see check()
    result.and(closed)
}

async fn write_pin(db: &mut SqliteConnection, pin: Option<String>) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM settings WHERE key = 'pin_hash'")
        .execute(&mut *db)
        .await?;
    if let Some(pin) = pin {
        sqlx::query("INSERT INTO settings (key, value) VALUES ('pin_hash', $1)")
            .bind(pin)
            .execute(&mut *db)
            .await?;
    }
    // The mode a new database gets from plugin-sql; VACUUM INTO does not keep it.
    // Closing the only connection writes the log back, so one file is left.
    sqlx::query("PRAGMA journal_mode = WAL")
        .execute(&mut *db)
        .await?;
    Ok(())
}

/// On start, before the DB is opened: swaps a prepared backup in. Returns
/// where the replaced database went. After an error the old database is back
/// and the backup is forgotten: a retry days later would drop newer data.
pub fn apply_pending(dir: &Path) -> io::Result<Option<PathBuf>> {
    let pending = dir.join(PENDING);
    if !pending.exists() {
        return Ok(None);
    }
    let live = dir.join(LIVE);
    // From the pending file, not the clock: a start after a crash in the middle
    // continues with the same name, so the DB and its log stay together.
    let mut stamp = fs::metadata(&pending)?
        .modified()?
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let name = |stamp: u64| dir.join(format!("life-os-before-restore-{stamp}.db"));
    while live.exists() && name(stamp).exists() {
        stamp += 1; // never over an older copy
    }
    let old = name(stamp);
    let mut moved = Vec::new();
    let result = FILES
        .iter()
        .map(|suffix| (beside(&live, suffix), beside(&old, suffix)))
        .filter(|(from, _)| from.exists())
        .try_for_each(|(from, to)| {
            rename(&from, &to)?;
            moved.push((from, to));
            Ok(())
        })
        .and_then(|()| rename(&pending, &live));
    if let Err(error) = result {
        // Put everything back: starting without the DB would create an empty one.
        for (from, to) in moved.iter().rev() {
            rename(to, from)?;
        }
        if live.exists() {
            remove_db(&pending);
        }
        return Err(error);
    }
    Ok(Some(old))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations::migrations;
    use sqlx::Row;
    use tauri::async_runtime::block_on;

    /// An empty folder of its own for every test.
    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("life-os-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    async fn open(path: &Path) -> SqliteConnection {
        let options = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true);
        SqliteConnection::connect_with(&options)
            .await
            .expect("open")
    }

    /// A database as the app makes it, with the first `count` migrations.
    fn database(path: &Path, count: usize, budget: &str) {
        block_on(async {
            let mut db = open(path).await;
            let list = migrations().into_iter().take(count).map(as_sqlx).collect();
            sqlx::migrate::Migrator {
                migrations: std::borrow::Cow::Owned(list),
                ..sqlx::migrate::Migrator::DEFAULT
            }
            .run_direct(&mut db)
            .await
            .expect("migrate");
            set(&mut db, "monthly_budget", budget).await;
            db.close().await.expect("close");
        });
    }

    async fn set(db: &mut SqliteConnection, key: &str, value: &str) {
        sqlx::query("INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)")
            .bind(key)
            .bind(value)
            .execute(db)
            .await
            .expect("set");
    }

    fn setting(path: &Path, key: &str) -> Option<String> {
        block_on(async {
            let mut db = open(path).await;
            let row = sqlx::query("SELECT value FROM settings WHERE key = $1")
                .bind(key)
                .fetch_optional(&mut db)
                .await
                .expect("select");
            db.close().await.expect("close");
            row.map(|r| r.get(0))
        })
    }

    fn run(path: &Path, sql: &'static str) {
        block_on(async {
            let mut db = open(path).await;
            sqlx::raw_sql(sql).execute(&mut db).await.expect("sql");
            db.close().await.expect("close");
        });
    }

    fn all() -> usize {
        migrations().len()
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .expect("dir")
            .map(|e| e.expect("entry").file_name().into_string().expect("name"))
            .collect();
        names.sort();
        names
    }

    #[test]
    fn restores_a_backup_on_the_next_start_and_keeps_the_old_database() {
        let dir = folder("restore");
        database(&dir.join(LIVE), all(), "100");
        let backup = folder("restore-from").join("záloha.db");
        database(&backup, all(), "200");

        block_on(prepare(&dir, &backup, migrations())).expect("valid backup");
        assert_eq!(
            setting(&dir.join(LIVE), "monthly_budget").as_deref(),
            Some("100"),
            "nothing changes before the restart"
        );

        let old = apply_pending(&dir).expect("swap").expect("was pending");
        assert_eq!(
            setting(&dir.join(LIVE), "monthly_budget").as_deref(),
            Some("200")
        );
        assert_eq!(setting(&old, "monthly_budget").as_deref(), Some("100"));
        assert_eq!(names(&dir).len(), 2, "no leftovers: {:?}", names(&dir));
        assert!(backup.exists(), "the backup itself stays");
        assert_eq!(apply_pending(&dir).expect("second start"), None);
    }

    #[test]
    fn accepts_a_backup_from_an_older_version() {
        let dir = folder("older");
        database(&dir.join(LIVE), all(), "100");
        let backup = dir.join("old.db");
        database(&backup, 1, "200");
        assert_eq!(block_on(prepare(&dir, &backup, migrations())), Ok(()));
    }

    #[test]
    fn keeps_the_current_pin_not_the_one_in_the_backup() {
        let dir = folder("pin");
        let (live, backup) = (dir.join(LIVE), dir.join("backup.db"));
        database(&live, all(), "100");
        database(&backup, all(), "200");
        run(
            &backup,
            "INSERT INTO settings (key, value) VALUES ('pin_hash', 'old')",
        );
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        assert_eq!(setting(&dir.join(PENDING), "pin_hash"), None);

        run(
            &live,
            "INSERT INTO settings (key, value) VALUES ('pin_hash', 'now')",
        );
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        assert_eq!(
            setting(&dir.join(PENDING), "pin_hash").as_deref(),
            Some("now")
        );
    }

    #[test]
    fn refuses_what_is_not_a_usable_backup() {
        let dir = folder("refuse");
        let live = dir.join(LIVE);
        database(&live, all(), "100");
        let file = |name: &str| dir.join(name);
        let refused = |path: &Path| block_on(prepare(&dir, path, migrations())).unwrap_err();

        fs::write(file("text.db"), "just some text, definitely not SQLite").expect("write");
        assert_eq!(refused(&file("text.db")), Refusal::NotBackup);

        fs::write(file("empty.db"), "").expect("write");
        assert_eq!(refused(&file("empty.db")), Refusal::NotBackup);

        run(&file("other.db"), "CREATE TABLE notes (id INTEGER)");
        assert_eq!(refused(&file("other.db")), Refusal::NotBackup);

        database(&file("newer.db"), all(), "1");
        run(
            &file("newer.db"),
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time)
             VALUES (999, 'future', 1, x'00', 0)",
        );
        assert_eq!(refused(&file("newer.db")), Refusal::Newer);

        database(&file("changed.db"), all(), "1");
        run(
            &file("changed.db"),
            "UPDATE _sqlx_migrations SET checksum = x'00' WHERE version = 2",
        );
        assert_eq!(refused(&file("changed.db")), Refusal::NotBackup);

        database(&file("orphan.db"), all(), "1");
        run(
            &file("orphan.db"),
            "PRAGMA foreign_keys = OFF;
             INSERT INTO transactions (date, amount, category_id) VALUES ('2026-12-01', 100, 9999)",
        );
        assert_eq!(refused(&file("orphan.db")), Refusal::Damaged);

        assert_eq!(refused(&live), Refusal::Current);
        assert_eq!(refused(&file("missing.db")), Refusal::Failed);

        assert!(!dir.join(PENDING).exists());
        assert!(!dir.join(CANDIDATE).exists(), "no leftovers");
        assert_eq!(apply_pending(&dir).expect("start"), None);
        assert_eq!(setting(&live, "monthly_budget").as_deref(), Some("100"));
    }

    #[test]
    fn an_interrupted_swap_is_finished_on_the_next_start() {
        let dir = folder("interrupted");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        // Power went off after the old database was moved away.
        fs::rename(dir.join(LIVE), dir.join("moved.db")).expect("rename");
        apply_pending(&dir).expect("swap");
        assert_eq!(
            setting(&dir.join(LIVE), "monthly_budget").as_deref(),
            Some("200")
        );
    }

    #[test]
    fn a_leftover_wal_never_joins_the_restored_database() {
        let dir = folder("wal");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        fs::write(dir.join("life-os.db-wal"), "stale").expect("write");
        let old = apply_pending(&dir).expect("swap").expect("pending");
        assert!(!dir.join("life-os.db-wal").exists());
        assert!(PathBuf::from(format!("{}-wal", old.display())).exists());
    }

    /// Windows keeps the modified time when copying, so two restores of one
    /// backup can look the same.
    fn stamp_pending(dir: &Path) {
        fs::File::options()
            .write(true)
            .open(dir.join(PENDING))
            .and_then(|f| f.set_modified(UNIX_EPOCH + std::time::Duration::from_secs(1000)))
            .expect("mtime");
    }

    #[test]
    fn restoring_the_same_backup_twice_keeps_both_replaced_databases() {
        let dir = folder("twice");
        let backup = folder("twice-from").join("backup.db");
        database(&dir.join(LIVE), all(), "original");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        stamp_pending(&dir);
        let first = apply_pending(&dir).expect("swap").expect("pending");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        stamp_pending(&dir);
        let second = apply_pending(&dir).expect("swap").expect("pending");
        assert_ne!(first, second);
        assert_eq!(
            setting(&first, "monthly_budget").as_deref(),
            Some("original")
        );
    }

    #[test]
    fn a_leftover_rollback_journal_goes_away_with_the_old_database() {
        let dir = folder("journal");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        fs::write(dir.join("life-os.db-journal"), "stale").expect("write");
        apply_pending(&dir).expect("swap");
        assert!(!dir.join("life-os.db-journal").exists());
    }

    #[test]
    fn a_read_only_backup_can_be_restored() {
        let dir = folder("read-only");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        let mut permissions = fs::metadata(&backup).expect("metadata").permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&backup, permissions).expect("chmod");
        assert_eq!(block_on(prepare(&dir, &backup, migrations())), Ok(()));
    }

    #[test]
    fn a_damaged_live_database_does_not_block_the_restore() {
        let dir = folder("damaged-live");
        let backup = dir.join("backup.db");
        fs::write(dir.join(LIVE), "damaged beyond repair").expect("write");
        database(&backup, all(), "200");
        assert_eq!(block_on(prepare(&dir, &backup, migrations())), Ok(()));
        apply_pending(&dir).expect("swap");
        assert_eq!(
            setting(&dir.join(LIVE), "monthly_budget").as_deref(),
            Some("200")
        );
    }

    #[test]
    fn a_failed_swap_changes_nothing_and_is_not_tried_again_later() {
        let dir = folder("failed-swap");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        stamp_pending(&dir);
        // A folder in the way of the log: the rename fails on every system.
        fs::write(dir.join("life-os.db-wal"), "").expect("write");
        fs::create_dir(dir.join("life-os-before-restore-1000.db-wal")).expect("mkdir");
        assert!(apply_pending(&dir).is_err());
        assert_eq!(
            setting(&dir.join(LIVE), "monthly_budget").as_deref(),
            Some("100")
        );
        assert_eq!(apply_pending(&dir).expect("next start"), None);
    }

    #[test]
    fn the_restored_database_keeps_the_wal_mode_of_a_new_one() {
        let dir = folder("wal-mode");
        let backup = dir.join("backup.db");
        database(&dir.join(LIVE), all(), "100");
        database(&backup, all(), "200");
        block_on(prepare(&dir, &backup, migrations())).expect("valid");
        apply_pending(&dir).expect("swap");
        let mode: String = block_on(async {
            sqlx::query_scalar("PRAGMA journal_mode")
                .fetch_one(&mut open(&dir.join(LIVE)).await)
                .await
                .expect("pragma")
        });
        assert_eq!(mode, "wal");
    }
}
