//! KAL-02: calendars read from an iCal address the user added. Without one, this
//! never uses the network. The address works like a password (who has it reads
//! the whole calendar), so it stays here: outside the DB and its backups, and no
//! answer or error for the frontend contains it.

use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State, async_runtime::Mutex};

const MAX_BYTES: usize = 5 * 1024 * 1024;
const TIMEOUT: Duration = Duration::from_secs(20);
/// Plan K4: how often an unforced refresh may ask again, in seconds.
const REFRESH_AFTER: u64 = 30 * 60;

/// One command at a time: they all read and rewrite the same file.
#[derive(Default)]
pub struct Lock(Mutex<()>);

/// Codes for the frontend, which has the texts (NFR-09).
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Failure {
    Url,
    Network,
    TooBig,
    NotCalendar,
    Storage,
}

impl From<io::Error> for Failure {
    fn from(_: io::Error) -> Self {
        Failure::Storage
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct Saved {
    id: u32,
    name: String,
    url: String,
    enabled: bool,
    fetched_at: u64, // unix seconds of the last success
    tried_at: u64,
}

/// What the frontend may know: no address, only its host.
#[derive(Serialize)]
pub struct Listed {
    id: u32,
    name: String,
    host: String,
    enabled: bool,
    fetched_at: u64,
    failed: bool,
}

/// The files: calendars.json with the addresses, calendar-<id>.ics as last seen.
struct Store {
    dir: PathBuf,
}

impl Store {
    fn list(&self) -> Result<Vec<Saved>, Failure> {
        match fs::read(self.dir.join("calendars.json")) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| Failure::Storage),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(error) => Err(error.into()),
        }
    }

    fn save(&self, calendars: &[Saved]) -> Result<(), Failure> {
        let bytes = serde_json::to_vec_pretty(calendars).map_err(|_| Failure::Storage)?;
        Ok(write_private(&self.dir.join("calendars.json"), &bytes)?)
    }

    fn content(&self, id: u32) -> PathBuf {
        self.dir.join(format!("calendar-{id}.ics"))
    }
}

/// Through a new file, so a crash keeps the old one. Only the user may read it.
fn write_private(path: &Path, bytes: &[u8]) -> io::Result<()> {
    use io::Write;
    let new = path.with_extension("new");
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&new)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file); // Windows does not rename an open file
    fs::rename(new, path)
}

/// `webcal://` is what calendars offer to click, it means https.
fn address(input: &str) -> Result<reqwest::Url, Failure> {
    let input = input.trim();
    let input = match input.get(..9) {
        Some(scheme) if scheme.eq_ignore_ascii_case("webcal://") => {
            format!("https://{}", &input[9..])
        }
        _ => input.to_owned(),
    };
    let url = reqwest::Url::parse(&input).map_err(|_| Failure::Url)?;
    (url.scheme() == "https" && url.has_host())
        .then_some(url)
        .ok_or(Failure::Url)
}

fn client(https_only: bool) -> Result<reqwest::Client, Failure> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        // Fails only when the updater was faster, and then there is one. The same
        // provider as there: the newer aws-lc would need a C toolchain to build.
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .https_only(https_only) // redirects too
        .timeout(TIMEOUT)
        .user_agent("life-os")
        .build()
        .map_err(|_| Failure::Network)
}

async fn download(client: &reqwest::Client, url: reqwest::Url) -> Result<Vec<u8>, Failure> {
    // The error of reqwest contains the address, so it is dropped here.
    let mut response = client
        .get(url)
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| Failure::Network)?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| Failure::Network)? {
        if body.len() + chunk.len() > MAX_BYTES {
            return Err(Failure::TooBig);
        }
        body.extend_from_slice(&chunk);
    }
    // A private Google address answers with a sign-in page and 200.
    let text = String::from_utf8_lossy(&body);
    if !text
        .trim_start_matches('\u{feff}')
        .trim_start()
        .starts_with("BEGIN:VCALENDAR")
    {
        return Err(Failure::NotCalendar);
    }
    Ok(body)
}

/// Downloads first: an address that does not work is never stored.
async fn add(
    store: &Store,
    client: &reqwest::Client,
    name: &str,
    url: reqwest::Url,
    now: u64,
) -> Result<(), Failure> {
    let mut calendars = store.list()?;
    let content = download(client, url.clone()).await?;
    let id = calendars.iter().map(|c| c.id).max().unwrap_or(0) + 1;
    write_private(&store.content(id), &content)?;
    calendars.push(Saved {
        id,
        name: name.trim().to_owned(),
        url: url.into(),
        enabled: true,
        fetched_at: now,
        tried_at: now,
    });
    store.save(&calendars)
}

/// True when something new was stored. A failed one keeps its last content.
async fn refresh(
    store: &Store,
    client: &reqwest::Client,
    now: u64,
    force: bool,
) -> Result<bool, Failure> {
    let mut calendars = store.list()?;
    let mut tried = false;
    let mut changed = false;
    for calendar in calendars.iter_mut().filter(|c| c.enabled) {
        // A clock set back must not stop the refresh, so the difference is absolute.
        if !force && now.abs_diff(calendar.tried_at) < REFRESH_AFTER {
            continue;
        }
        tried = true;
        calendar.tried_at = now;
        let url = reqwest::Url::parse(&calendar.url).map_err(|_| Failure::Storage)?;
        if let Ok(content) = download(client, url).await {
            write_private(&store.content(calendar.id), &content)?;
            calendar.fetched_at = now;
            changed = true;
        }
    }
    if tried {
        store.save(&calendars)?;
    }
    Ok(changed)
}

fn listed(calendars: Vec<Saved>) -> Vec<Listed> {
    calendars
        .into_iter()
        .map(|c| Listed {
            id: c.id,
            name: c.name,
            host: reqwest::Url::parse(&c.url)
                .ok()
                .and_then(|url| url.host_str().map(str::to_owned))
                .unwrap_or_default(),
            enabled: c.enabled,
            fetched_at: c.fetched_at,
            failed: c.tried_at != c.fetched_at,
        })
        .collect()
}

fn delete(store: &Store, id: u32) -> Result<(), Failure> {
    let mut calendars = store.list()?;
    calendars.retain(|c| c.id != id);
    store.save(&calendars)?;
    match fs::remove_file(store.content(id)) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

/// The last content of every calendar that is on.
fn contents(store: &Store) -> Result<Vec<String>, Failure> {
    store
        .list()?
        .iter()
        .filter(|c| c.enabled)
        .map(|c| match fs::read(store.content(c.id)) {
            Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.into()),
        })
        .filter_map(Result::transpose)
        .collect()
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_secs())
}

fn store(app: &AppHandle) -> Result<Store, Failure> {
    let dir = app.path().app_config_dir().map_err(|_| Failure::Storage)?;
    Ok(Store { dir })
}

#[tauri::command]
pub async fn list_calendars(app: AppHandle, lock: State<'_, Lock>) -> Result<Vec<Listed>, Failure> {
    let _guard = lock.0.lock().await;
    Ok(listed(store(&app)?.list()?))
}

#[tauri::command]
pub async fn add_calendar(
    app: AppHandle,
    lock: State<'_, Lock>,
    name: String,
    url: String,
) -> Result<(), Failure> {
    let url = address(&url)?;
    let _guard = lock.0.lock().await;
    add(&store(&app)?, &client(true)?, &name, url, now()).await
}

#[tauri::command]
pub async fn enable_calendar(
    app: AppHandle,
    lock: State<'_, Lock>,
    id: u32,
    enabled: bool,
) -> Result<(), Failure> {
    let _guard = lock.0.lock().await;
    let store = store(&app)?;
    let mut calendars = store.list()?;
    for calendar in calendars.iter_mut().filter(|c| c.id == id) {
        calendar.enabled = enabled;
    }
    store.save(&calendars)
}

#[tauri::command]
pub async fn delete_calendar(
    app: AppHandle,
    lock: State<'_, Lock>,
    id: u32,
) -> Result<(), Failure> {
    let _guard = lock.0.lock().await;
    delete(&store(&app)?, id)
}

#[tauri::command]
pub async fn refresh_calendars(
    app: AppHandle,
    lock: State<'_, Lock>,
    force: bool,
) -> Result<bool, Failure> {
    let _guard = lock.0.lock().await;
    refresh(&store(&app)?, &client(true)?, now(), force).await
}

#[tauri::command]
pub async fn read_calendars(app: AppHandle, lock: State<'_, Lock>) -> Result<Vec<String>, Failure> {
    let _guard = lock.0.lock().await;
    contents(&store(&app)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
        sync::atomic::{AtomicU32, Ordering},
        thread,
    };
    use tauri::async_runtime::block_on;

    const ICS: &str = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";

    fn temp_store() -> Store {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "life-os-calendar-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp dir");
        Store { dir }
    }

    /// Answers one request after another, then refuses connections.
    fn server(answers: Vec<String>) -> reqwest::Url {
        let listener = TcpListener::bind("127.0.0.1:0").expect("port");
        let port = listener.local_addr().expect("address").port();
        thread::spawn(move || {
            for answer in answers {
                let (mut stream, _) = listener.accept().expect("request");
                let _ = stream.read(&mut [0; 4096]);
                let _ = stream.write_all(answer.as_bytes());
            }
        });
        reqwest::Url::parse(&format!("http://127.0.0.1:{port}/secret-token/basic.ics"))
            .expect("url")
    }

    fn ok(body: &str) -> String {
        format!(
            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    fn try_add(store: &Store, url: reqwest::Url) -> Result<(), Failure> {
        block_on(add(
            store,
            &client(false).expect("client"),
            " Work ",
            url,
            1000,
        ))
    }

    #[test]
    fn takes_https_and_webcal_only() {
        let url = |input| address(input).map(String::from);
        assert_eq!(url(" webcal://a.cz/x "), Ok("https://a.cz/x".into()));
        assert_eq!(url("WEBCAL://a.cz/x"), Ok("https://a.cz/x".into()));
        assert_eq!(url("https://a.cz/x"), Ok("https://a.cz/x".into()));
        for bad in [
            "",
            "http://a.cz/x",
            "file:///etc/passwd",
            "a.cz/x",
            "šššššš",
        ] {
            assert_eq!(url(bad), Err(Failure::Url), "{bad}");
        }
    }

    #[test]
    fn an_added_calendar_is_stored_and_its_address_never_leaves() {
        let store = temp_store();
        try_add(&store, server(vec![ok(ICS)])).expect("added");
        assert_eq!(contents(&store), Ok(vec![ICS.to_owned()]));
        let seen = serde_json::to_string(&listed(store.list().expect("list"))).expect("json");
        assert!(seen.contains("127.0.0.1") && seen.contains("\"Work\""));
        assert!(!seen.contains("secret-token"), "{seen}");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let file = fs::metadata(store.dir.join("calendars.json")).expect("file");
            assert_eq!(file.permissions().mode() & 0o777, 0o600);
        }
    }

    #[test]
    fn what_does_not_work_is_not_stored() {
        let big = format!("{ICS}{}", "x".repeat(MAX_BYTES));
        for (answer, failure) in [
            (ok("<html>Sign in</html>"), Failure::NotCalendar),
            (ok(&big), Failure::TooBig),
            (
                "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n".into(),
                Failure::Network,
            ),
        ] {
            let store = temp_store();
            assert_eq!(try_add(&store, server(vec![answer])), Err(failure));
            assert_eq!(fs::read_dir(&store.dir).expect("dir").count(), 0);
        }
    }

    #[test]
    fn the_real_client_refuses_plain_http() {
        let store = temp_store();
        let client = client(true).expect("client");
        let url = server(vec![ok(ICS)]);
        assert_eq!(
            block_on(add(&store, &client, "x", url, 1000)),
            Err(Failure::Network)
        );
    }

    #[test]
    fn refreshes_after_half_an_hour_and_offline_keeps_the_last_content() {
        let store = temp_store();
        let newer = ICS.replace("2.0", "2.0\r\nX-NEW:1");
        try_add(&store, server(vec![ok(ICS), ok(&newer)])).expect("added");
        let client = client(false).expect("client");
        let run = |now, force| block_on(refresh(&store, &client, now, force));
        assert_eq!(run(1000 + REFRESH_AFTER - 1, false), Ok(false), "too soon");
        assert_eq!(run(1000 + REFRESH_AFTER, false), Ok(true));
        assert_eq!(contents(&store), Ok(vec![newer.clone()]));
        // The server is gone.
        assert_eq!(run(9000, true), Ok(false));
        assert_eq!(contents(&store), Ok(vec![newer]));
        let list = listed(store.list().expect("list"));
        assert!(list[0].failed && list[0].fetched_at == 1000 + REFRESH_AFTER);
    }

    #[test]
    fn a_calendar_turned_off_is_not_asked_and_a_deleted_one_leaves_nothing() {
        let store = temp_store();
        try_add(&store, server(vec![ok(ICS), ok(ICS)])).expect("added");
        let mut calendars = store.list().expect("list");
        calendars[0].enabled = false;
        store.save(&calendars).expect("saved");
        let client = client(false).expect("client");
        assert_eq!(block_on(refresh(&store, &client, 99_999, true)), Ok(false));
        assert_eq!(contents(&store), Ok(vec![]));
        delete(&store, 1).expect("deleted");
        assert!(!store.content(1).exists());
        assert_eq!(store.list().map(|list| list.len()), Ok(0));
    }
}
