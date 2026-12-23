//! SYS-04: with calendar.rs the only code in the app that uses the network. It
//! asks GitHub for a newer version and, after a click, installs it. The updater checks the signature.

use serde::Serialize;
use std::{ffi::OsStr, sync::Mutex, time::Duration};
use tauri::{AppHandle, Config, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// The update found by the last check, waiting for the user's click.
#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct Available {
    version: String,
    /// False = the user has to download it (see `can_install`).
    installable: bool,
}

/// Only the release config has the address and the key (plan U6).
pub fn configured(config: &Config) -> bool {
    config.plugins.0.contains_key("updater")
}

/// On Linux only an AppImage can replace itself (plan U7).
fn can_install(windows: bool, appimage: Option<&OsStr>) -> bool {
    windows || appimage.is_some()
}

#[tauri::command]
pub fn update_supported(app: AppHandle) -> bool {
    configured(app.config())
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<Option<Available>, String> {
    if !configured(app.config()) {
        return Ok(None); // the plugin is not loaded, asking it would panic
    }
    let found = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?;
    let available = found.as_ref().map(|update| Available {
        version: update.version.clone(),
        installable: can_install(cfg!(windows), std::env::var_os("APPIMAGE").as_deref()),
    });
    *pending.0.lock().map_err(|e| e.to_string())? = found;
    Ok(available)
}

/// Returns only after a failure: on success the new version starts. The update
/// stays pending, so the user can try again.
#[tauri::command]
pub async fn install_update(app: AppHandle, pending: State<'_, Pending>) -> Result<(), String> {
    let update = pending.0.lock().map_err(|e| e.to_string())?.clone();
    update
        .ok_or("no update was found")?
        .download_and_install(|_, _| (), || ())
        .await
        .map_err(|e| e.to_string())?;
    app.request_restart(); // on Windows the installer has already closed the app
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(json: &str) -> Config {
        serde_json::from_str(json).expect("config")
    }

    #[test]
    fn a_development_build_has_no_updater() {
        assert!(!configured(&config(include_str!("../tauri.conf.json"))));
    }

    #[test]
    fn the_release_build_takes_signed_updates_from_this_repository() {
        let release = config(include_str!("../tauri.release.conf.json"));
        assert!(configured(&release));
        let updater = &release.plugins.0["updater"];
        assert_eq!(
            updater["endpoints"][0],
            "https://github.com/Vladc3/lifeos/releases/latest/download/latest.json"
        );
        assert_eq!(updater["requireSignedVersion"], true);
        assert!(updater["pubkey"].as_str().is_some_and(|k| k.len() > 100));
        assert_eq!(updater.get("dangerousInsecureTransportProtocol"), None);
    }

    #[test]
    fn only_windows_and_an_appimage_replace_themselves() {
        assert!(can_install(true, None));
        assert!(can_install(
            false,
            Some(OsStr::new("/home/x/Life.AppImage"))
        ));
        assert!(!can_install(false, None));
    }
}
