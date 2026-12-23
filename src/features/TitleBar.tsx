import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { ui } from "../i18n";

/**
 * Windows draws no title bar for us (tauri.windows.conf.json), so the app has
 * its own, of the same glass. main.tsx sets data-os; elsewhere this is nothing.
 */
export function TitleBar() {
  if (document.documentElement.dataset.os !== "windows") return null;
  return <Bar />;
}

function Bar() {
  const t = ui.window;
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const read = () =>
      getCurrentWindow()
        .isMaximized()
        .then(setMaximized, () => undefined);
    void read();
    window.addEventListener("resize", read); // also Win+Up and a drag to the edge
    return () => window.removeEventListener("resize", read);
  }, []);

  // Closing goes through CloseRequested in Rust: the app hides to the tray.
  const buttons: ["minimize" | "toggleMaximize" | "close", string, string][] = [
    ["minimize", t.minimize, "M1 5.5h9"],
    maximized
      ? ["toggleMaximize", t.restore, "M1.5 3.5h6v6h-6zM3.5 3.5v-2h6v6h-2"]
      : ["toggleMaximize", t.maximize, "M1.5 1.5h8v8h-8z"],
    ["close", t.close, "M1.5 1.5l8 8M9.5 1.5l-8 8"],
  ];

  return (
    <header className="titlebar" data-tauri-drag-region>
      <span className="pointer-events-none flex-1 px-4 text-sm font-medium text-text-muted">
        {ui.appName}
      </span>
      {buttons.map(([action, label, path]) => (
        <button
          key={action}
          type="button"
          tabIndex={-1} // like the system ones: Alt+F4 and Win+arrows do the same
          aria-label={label}
          title={label}
          onClick={() => void getCurrentWindow()[action]()}
          className={`grid h-full w-12 place-items-center transition-colors duration-150 ${action === "close" ? "hover:bg-danger hover:text-bg" : "hover:bg-text/12"}`}
        >
          <svg
            viewBox="0 0 11 11"
            aria-hidden
            className="size-[11px]"
            fill="none"
            stroke="currentColor"
          >
            <path d={path} />
          </svg>
        </button>
      ))}
    </header>
  );
}
