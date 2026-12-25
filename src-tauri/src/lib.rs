mod autobackup;
mod backup;
mod calendar;
mod migrations;
mod pin;
#[cfg(target_os = "linux")]
mod rename;
mod update;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, Manager, State, WindowEvent,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_notification::NotificationExt;

/// HAB-07 (plan F5, E1): how often the frontend checks whether a check-in is due.
/// The tick comes from Rust, because JS timers may be slowed in a hidden webview (Q7).
/// The 2-minute window (R3) needs a tick at least every minute.
const CHECKIN_TICK: Duration = Duration::from_secs(30);

/// SYS-01 "Nový výdaj" (plan F2, E8). The click is stored, not only emitted:
/// right after start the frontend may not listen yet and an event would be lost.
/// The frontend takes it after `listen` and on every `new-expense` event.
#[derive(Default)]
struct NewExpenseRequested(AtomicBool);

impl NewExpenseRequested {
    fn request(&self) {
        self.0.store(true, Ordering::SeqCst);
    }

    fn take(&self) -> bool {
        self.0.swap(false, Ordering::SeqCst)
    }
}

#[tauri::command]
fn take_new_expense(requested: State<NewExpenseRequested>) -> bool {
    requested.take()
}

/// Open, New expense, Quit: the texts live in src/i18n, the menu here (NFR-09).
struct TrayItems([MenuItem<tauri::Wry>; 3]);

#[tauri::command]
fn set_tray_labels(items: State<TrayItems>, labels: [String; 3]) -> Result<(), String> {
    for (item, label) in items.0.iter().zip(labels) {
        item.set_text(label).map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// NFR-06. Async: Argon2 is slow on purpose and must not freeze the window.
#[tauri::command(async)]
fn hash_pin(pin: String) -> Result<String, String> {
    pin::hash(&pin)
}

#[tauri::command(async)]
fn verify_pin(pin: String, hash: String) -> bool {
    pin::verify(&pin, &hash)
}

/// NFR-05: on success the app restarts with the backup, so only a refusal returns.
#[tauri::command]
async fn restore_backup(app: AppHandle, path: String) -> Result<(), &'static str> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|_| backup::Refusal::Failed.code())?;
    backup::prepare(&dir, path.as_ref(), migrations::migrations())
        .await
        .map_err(|refusal| refusal.code())?;
    app.request_restart();
    Ok(())
}

/// NFR-05: the last restore did not happen, the user must know. Read, not taken:
/// StrictMode asks twice.
#[derive(Default)]
struct RestoreFailed(AtomicBool);

#[tauri::command]
fn restore_failed(failed: State<RestoreFailed>) -> bool {
    failed.0.load(Ordering::SeqCst)
}

/// Swaps a prepared backup in. A plugin, because plugins start before any
/// window exists, so nothing can have the DB open yet.
fn restore_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("restore")
        .setup(|app, _| {
            let dir = app.path().app_config_dir()?;
            if let Err(error) = backup::apply_pending(&dir) {
                // The old DB is back in place; the frontend tells the user.
                eprintln!("restore failed: {error}");
                app.state::<RestoreFailed>().0.store(true, Ordering::SeqCst);
                if !dir.join("life-os.db").exists() {
                    return Err(error.into());
                }
            }
            Ok(())
        })
        .build()
}

/// Relative to the app config dir, which differs between dev and release
/// identifiers, so dev never touches real data (PUB-03).
const DB_URL: &str = "sqlite:life-os.db";

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin (SYS-03): plugin-sql has no busy_timeout, so a
        // second process on the same DB would fail with SQLITE_BUSY.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app)
        }))
        .manage(RestoreFailed::default())
        .plugin(restore_plugin()) // after single-instance: only one process may swap
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations::migrations())
                .build(),
        )
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(NewExpenseRequested::default())
        .manage(update::Pending::default())
        .manage(calendar::Lock::default())
        .invoke_handler(tauri::generate_handler![
            take_new_expense,
            set_tray_labels,
            hash_pin,
            verify_pin,
            restore_backup,
            restore_failed,
            autobackup::auto_backup_start,
            autobackup::auto_backup_finish,
            autobackup::auto_backup_last,
            calendar::list_calendars,
            calendar::add_calendar,
            calendar::enable_calendar,
            calendar::delete_calendar,
            calendar::refresh_calendars,
            calendar::read_calendars,
            update::update_supported,
            update::check_update,
            update::install_update
        ])
        .setup(|app| {
            if update::configured(app.config()) {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }

            #[cfg(target_os = "linux")]
            if let Ok(config) = app.path().config_dir() {
                use tauri_plugin_autostart::ManagerExt;
                let name = &app.package_info().name;
                if let Err(error) =
                    rename::take_over_autostart(&config.join("autostart"), name, || {
                        app.autolaunch().enable().map_err(std::io::Error::other)
                    })
                {
                    eprintln!("autostart was not taken over: {error}");
                }
            }

            // English until the frontend knows the language (set_tray_labels, NFR-09).
            let open = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
            let new_expense =
                MenuItem::with_id(app, "new_expense", "New expense", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &new_expense, &quit])?;
            app.manage(TrayItems([open, new_expense, quit]));
            let icon = app
                .default_window_icon()
                .cloned()
                .expect("bundle icon is configured in tauri.conf.json");
            // Stable id: the default contains the PID, so Omarchy's bar can't remember a pin.
            TrayIconBuilder::with_id(app.config().identifier.clone())
                .icon(icon)
                .tooltip("Daypane")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_main_window(app),
                    "new_expense" => {
                        app.state::<NewExpenseRequested>().request();
                        show_main_window(app);
                        let _ = app.emit("new-expense", ());
                    }
                    "quit" => app.exit(0), // bypasses CloseRequested below
                    _ => {}
                })
                .build(app)?;

            // HAB-07: a click on a check-in opens Dnes. Registered before any
            // notification is shown, otherwise its click would not be reported.
            let handle = app.handle().clone();
            app.notification().on_action(move |action| {
                if action.action_id() == "tap" {
                    show_main_window(&handle);
                    let _ = handle.emit("open-today", ());
                }
            })?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                loop {
                    std::thread::sleep(CHECKIN_TICK);
                    let _ = handle.emit("checkin-tick", ());
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // SYS-01: closing the window hides it to the tray; only "Ukončit" quits.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::NewExpenseRequested;

    #[test]
    fn a_tray_click_is_taken_exactly_once() {
        let flag = NewExpenseRequested::default();
        assert!(!flag.take(), "nothing requested yet");
        flag.request();
        flag.request(); // two quick clicks still open one dialog
        assert!(flag.take());
        assert!(!flag.take(), "already taken");
    }
}
