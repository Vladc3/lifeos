//! NFR-05: a copy of the database once a day, next to it, the last 7 are kept.
//! The frontend writes the copy (`VACUUM INTO`), only it has the DB open. It goes
//! to a `.part` file first, so an interrupted copy never looks like a backup.

use std::{
    fs, io,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};

const DIR: &str = "auto-backup";
const KEEP: usize = 7;

/// "YYYY-MM-DD" only: the day becomes a part of a file name.
fn is_day(day: &str) -> bool {
    day.len() == 10
        && day.bytes().enumerate().all(|(i, b)| {
            if i == 4 || i == 7 {
                b == b'-'
            } else {
                b.is_ascii_digit()
            }
        })
}

fn file(dir: &Path, day: &str, suffix: &str) -> PathBuf {
    dir.join(format!("daypane-auto-{day}.{suffix}"))
}

/// Finished backups, the oldest first.
fn days(dir: &Path) -> io::Result<Vec<String>> {
    let entries = match fs::read_dir(dir) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        other => other?,
    };
    let mut days: Vec<String> = entries
        .filter_map(|entry| {
            let name = entry.ok()?.file_name().into_string().ok()?;
            let day = name.strip_prefix("daypane-auto-")?.strip_suffix(".db")?;
            is_day(day).then(|| day.to_owned())
        })
        .collect();
    days.sort();
    Ok(days)
}

/// Where to write today's copy, None when it is there already.
fn start(dir: &Path, day: &str) -> io::Result<Option<PathBuf>> {
    if !is_day(day) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    if file(dir, day, "db").exists() {
        return Ok(None);
    }
    fs::create_dir_all(dir)?;
    let part = file(dir, day, "part");
    if part.exists() {
        fs::remove_file(&part)?; // VACUUM INTO refuses a file with content
    }
    Ok(Some(part))
}

/// The copy is whole: it gets its name, and only then do old ones go away.
fn finish(dir: &Path, day: &str) -> io::Result<()> {
    if !is_day(day) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    fs::rename(file(dir, day, "part"), file(dir, day, "db"))?;
    let days = days(dir)?;
    for old in &days[..days.len().saturating_sub(KEEP)] {
        fs::remove_file(file(dir, old, "db"))?;
    }
    Ok(())
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(DIR))
}

#[tauri::command]
pub fn auto_backup_start(app: AppHandle, day: String) -> Result<Option<String>, String> {
    let part = start(&folder(&app)?, &day).map_err(|e| e.to_string())?;
    Ok(part.map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub fn auto_backup_finish(app: AppHandle, day: String) -> Result<(), String> {
    finish(&folder(&app)?, &day).map_err(|e| e.to_string())
}

/// The folder and the day of the newest backup, for Settings.
#[tauri::command]
pub fn auto_backup_last(app: AppHandle) -> Result<Option<(String, String)>, String> {
    let dir = folder(&app)?;
    let last = days(&dir).map_err(|e| e.to_string())?.pop();
    Ok(last.map(|day| (dir.to_string_lossy().into_owned(), day)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("daypane-auto-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir.join(DIR)
    }

    fn backup(dir: &Path, day: &str) {
        let part = start(dir, day).expect("start").expect("not there yet");
        fs::write(part, day).expect("write");
        finish(dir, day).expect("finish");
    }

    #[test]
    fn keeps_the_last_seven_days_and_nothing_else_is_touched() {
        let dir = folder("keep");
        fs::create_dir_all(&dir).expect("dir");
        fs::write(dir.join("notes.db"), "mine").expect("write");
        for day in 1..=9 {
            backup(&dir, &format!("2026-01-0{day}"));
        }
        let kept = days(&dir).expect("days");
        assert_eq!(kept.len(), KEEP);
        assert_eq!(kept[0], "2026-01-03");
        assert!(dir.join("notes.db").exists());
    }

    #[test]
    fn one_copy_a_day() {
        let dir = folder("once");
        backup(&dir, "2026-01-01");
        assert_eq!(start(&dir, "2026-01-01").expect("start"), None);
    }

    #[test]
    fn an_interrupted_copy_is_not_a_backup_and_is_written_again() {
        let dir = folder("part");
        backup(&dir, "2026-01-01");
        let part = start(&dir, "2026-01-02").expect("start").expect("path");
        fs::write(&part, "half").expect("write");
        assert_eq!(days(&dir).expect("days"), ["2026-01-01"]);
        assert_eq!(
            start(&dir, "2026-01-02").expect("again"),
            Some(part.clone())
        );
        assert!(!part.exists());
    }

    #[test]
    fn a_day_never_leads_out_of_the_folder() {
        for day in ["../../etc/x", "2026-01-1", "2026/01/01", ""] {
            assert!(start(&folder("path"), day).is_err(), "{day}");
        }
    }

    #[test]
    fn no_folder_yet_means_no_backups() {
        assert!(days(&folder("none")).expect("days").is_empty());
    }
}
