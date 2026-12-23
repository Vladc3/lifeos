import "@fontsource-variable/inter";
import "./index.css";
import { invoke } from "@tauri-apps/api/core";
import React from "react";
import ReactDOM from "react-dom/client";
import { openDb } from "./db";
import { loadLocale } from "./db/locale";
import { detectLocale, setLocale, ui } from "./i18n";

// NFR-09: the language is known before App loads, so its modules can read `ui`
// into constants. A DB that does not open is reported by App itself.
async function start() {
  // Only Windows has our own title bar and a see-through window (index.css).
  if (navigator.userAgent.includes("Windows NT"))
    document.documentElement.dataset.os = "windows";
  const { language, currency } = await openDb()
    .then((db) => loadLocale(db, navigator.languages))
    .catch(() => detectLocale(navigator.languages));
  setLocale(language, currency);
  document.documentElement.lang = language;
  const { open, newExpense, quit } = ui.tray;
  invoke("set_tray_labels", { labels: [open, newExpense, quit] }).catch(
    (cause: unknown) => console.error(cause), // the menu stays in English
  );

  const { default: App } = await import("./App");
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void start();
