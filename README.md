# Daypane

A local-first desktop app for habits and personal finance, built with Tauri 2, React, TypeScript and SQLite. One user, offline, Windows and Linux (including Hyprland). No server, no accounts, no telemetry. Your data stays on your disk. It goes online for two things only: a new version, once a day, which you can turn off, and the calendar you connect yourself, if you do.

Built in public as a learning project: getting better at building software with AI, one tested phase at a time.

## Why

I've tried habit apps before and quit for three reasons: I forgot to open them, logging felt like work, and one bad day wiped my streak. Daypane answers each one:

- It lives in the tray, starts on login and checks in twice a day (morning plan, evening wrap-up).
- Logging an expense or a habit takes under 5 seconds, keyboard first.
- "Never miss twice": a single missed day doesn't reset your streak.

It also answers one question every morning: how much can I spend today?

## Status

1.8.1, everything from the original spec plus accounts, updates from the app, four languages, a diary and events from your calendar:

- **Today**: three main tasks, one-click habit logging, the money you have for today, counted from your balances to your next payday, your top goal. A first-run wizard sets it up.
- **Habits**: monthly matrix, streaks with "never miss twice", at most three habits being built at once, monthly consistency, trend, top habits and identity votes. A "no-spend day" habit fills itself in from your expenses.
- **Finance**: accounts with running balances, transfers and net worth, quick entry (Ctrl+N or the tray), category limits, recurring payments, a switch to turn money tracking off, search, monthly charts.
- **Goals**: saving, limit and no-spend goals with priorities, investment accounts.
- **Week**: a short look back next to the week's habits and spending, offered every Sunday.
- **Diary**: a few words, mood and energy for each day, next to that day's tasks, habits and spending. Search finds words without accents.
- **Calendar**: a month or a week with your events, tasks, recurring payments and goal deadlines. Add events, repeat them, drag them to another day. They stay in the app. Events from the Google, iCloud or other calendar you already use show up next to them, read only, through its iCal address. Events can remind you, and a change can be undone.
- **System**: morning and evening reminders, start on login, backup and restore, optional PIN lock.

The UI speaks English, Czech, Slovak and Polish, with amounts in euros, Czech crowns or Polish złoty. The first run follows your system language; you can change both in **Settings → General**. Changing the currency does not convert amounts.

| Today                                    | Habits                                        |
| ---------------------------------------- | --------------------------------------------- |
| ![Today](docs/screenshots/today.png)     | ![Habits](docs/screenshots/habits.png)        |
| **Finance**                              | **Weekly review**                             |
| ![Finance](docs/screenshots/finance.png) | ![Weekly review](docs/screenshots/review.png) |
| **Diary**                                |                                               |
| ![Diary](docs/screenshots/diary.png)     | ![Calendar](docs/screenshots/calendar.png)    |

_Screenshots from made-up demo data (`npm run demo`)._

- Spec (Czech): [docs/PRD.md](docs/PRD.md)
- Roadmap: phases 0.1.0 → 1.0.0 in chapter 10 of the spec, plans in [docs/plans](docs/plans)

## Run it

Requirements: Node ≥ 22.13 (see `.nvmrc`), Rust stable, and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```bash
npm ci
npm run tauri dev       # development build, uses its own data folder
npm run build:release   # the version for real use: src-tauri/target/release/life-os
npm run demo            # English, `npm run demo -- cs` for Czech; replaces all dev transactions and limits with made-up data (never touches the real database)
npm run lint && npm test
```

Development and real data never mix: the default config uses the identifier `io.github.vladc3.lifeos.dev` ("Daypane Dev"), and only `npm run build:release` builds `io.github.vladc3.lifeos` ("Daypane"). The database lives in the app config folder (`~/.config/<identifier>` on Linux, `%APPDATA%\<identifier>` on Windows).

### Install

Pushing a version tag builds a Windows installer, an AppImage and a `.deb` in GitHub Actions ([release.yml](.github/workflows/release.yml)). They appear under Releases once a version is published. On Arch, `npm run build:release` and running the binary works too. The installers are not signed, so Windows SmartScreen asks before the first start.

A plain binary from `npm run build:release` shows Windows check-in notifications under a generic app name. The installer fixes that.

### Updates

From 1.1.0 the app checks GitHub once a day and offers a new version. It installs only after a click, backs up the database first and verifies the signature. The check can be turned off in **Settings → General**. On Linux only the AppImage replaces itself; other builds just tell you about the new version.

### Backup and PIN

- **Settings → Data and security → Export backup** saves everything as one `.db` file. It is not encrypted.
- **Restore from backup** checks the file first, then restarts the app with it. The replaced data stays next to the database as `life-os-before-restore-….db`.
- The PIN is a screen lock on start, not encryption. Forgotten it? Quit the app and remove it from the database:

  ```bash
  sqlite3 ~/.config/io.github.vladc3.lifeos/life-os.db "DELETE FROM settings WHERE key = 'pin_hash'"
  ```

### Linux / Hyprland notes

- Blank window: run with `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- Tray icon needs a StatusNotifierItem host in your bar (Waybar `tray` module, Omarchy's shell has one).
- "Start after login" writes `~/.config/autostart/<name>.desktop`. Hyprland only runs it when the session supports XDG autostart (for example via uwsm). Otherwise add `exec-once` with the binary path to your Hyprland config.
- Closing the window hides Daypane to the tray; quit from the tray menu.
- On Linux the tray menu opens on right click (two-finger tap on a touchpad). Left click does nothing, Tauri's tray can't receive it there.
- Check-in notifications need a running notification daemon (Omarchy's shell or mako). With "Do not disturb" on, Omarchy closes them at once and a click can't open the app.
- Date fields show dates in your system's format (WebKitGTK follows the OS locale, e.g. `10/26/2026` with `LANG=en_US`). The app stores and lists dates the same way either way.

## License

[MIT](LICENSE)
