//! PUB-06: the app was called Life OS until 1.6. On Windows the installer takes
//! the old installation over (installer/rename.nsh), here it is only Linux autostart.

use std::{fs, io, path::Path};

/// The entry is named after the app, so the renamed app would not see its own
/// one: Settings would say "off" while the old entry still starts it.
pub fn take_over_autostart(
    dir: &Path,
    name: &str,
    enable: impl FnOnce() -> io::Result<()>,
) -> io::Result<()> {
    let old = dir.join(format!("{}.desktop", name.replace("Daypane", "Life OS")));
    if !old.exists() {
        return Ok(());
    }
    enable()?;
    fs::remove_file(old)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("daypane-{}-{name}", std::process::id()));
        fs::create_dir_all(&dir).expect("mkdir");
        dir
    }

    #[test]
    fn the_old_entry_is_replaced_by_the_new_one() {
        let dir = folder("old");
        let (old, new) = (dir.join("Life OS.desktop"), dir.join("Daypane.desktop"));
        fs::write(&old, "old").expect("write");
        take_over_autostart(&dir, "Daypane", || fs::write(&new, "new")).expect("take over");
        assert!(new.exists() && !old.exists());
    }

    #[test]
    fn autostart_that_was_off_stays_off() {
        let dir = folder("off");
        take_over_autostart(&dir, "Daypane", || panic!("not asked for")).expect("nothing");
    }

    #[test]
    fn a_failure_keeps_the_old_entry() {
        let dir = folder("failure");
        let old = dir.join("Life OS.desktop");
        fs::write(&old, "old").expect("write");
        let failed = take_over_autostart(&dir, "Daypane", || Err(io::Error::other("full")));
        assert!(failed.is_err() && old.exists());
    }

    #[test]
    fn a_development_build_leaves_the_real_entry_alone() {
        let dir = folder("dev");
        let real = dir.join("Life OS.desktop");
        fs::write(&real, "old").expect("write");
        take_over_autostart(&dir, "Daypane Dev", || panic!("not its entry")).expect("nothing");
        assert!(real.exists());
    }
}
