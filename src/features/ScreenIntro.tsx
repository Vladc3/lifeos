import { useEffect, useState } from "react";
import { getSetting, setSetting } from "../db/settings";
import type { Db } from "../db/types";
import { ui } from "../i18n";
import { MODULES, type ModuleId } from "../lib/shortcuts";
import { ModuleIcon } from "./ModuleIcon";

const t = ui.intro;
const KEY = "intro_seen"; // modules put away, split by commas

const seen = async (db: Db) =>
  ((await getSetting(db, KEY)) ?? "").split(",").filter(Boolean);

/** ONB-07: what a screen is for, until the user puts it away. */
export function ScreenIntro(props: {
  db: Db;
  module: ModuleId;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, module } = props;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    seen(db).then(
      (list) => current && setOpen(!list.includes(module)),
      () => undefined, // only a help text, the screen itself reports the error
    );
    return () => {
      current = false;
    };
  }, [db, module]);

  async function close() {
    setOpen(false);
    await setSetting(db, KEY, [...(await seen(db)), module].join(","));
  }

  if (!open) return null;
  const text =
    props.moneyHidden && module === "today"
      ? t.todayNoMoney
      : t.modules[module];
  return (
    <section
      aria-label={ui.modules[module]}
      className="panel mb-5 flex flex-wrap items-center gap-x-5 gap-y-3"
    >
      <div className="min-w-0 flex-1 basis-80 space-y-1">
        <p className="font-semibold">{text.what}</p>
        <p className="text-text-muted">{text.how}</p>
      </div>
      <button
        type="button"
        className="btn"
        onClick={() => void close().catch(() => undefined)}
      >
        {t.gotIt}
      </button>
    </section>
  );
}

/** ONB-06: the step of the wizard with all screens and what they are for. */
export function ScreenList() {
  return (
    <ul className="list">
      {MODULES.map((module) => (
        <li key={module} className="row flex items-start gap-4 px-5 py-3.5">
          <span className="mt-0.5">
            <ModuleIcon module={module} />
          </span>
          <span>
            <span className="block font-semibold">{ui.modules[module]}</span>
            <span className="text-text-muted">{t.modules[module].what}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Settings → Systém: for who put them away too early. */
export function IntroSettings({ db }: { db: Db }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="panel flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="btn"
        onClick={() =>
          void setSetting(db, KEY, "").then(
            () => setMessage(t.againDone),
            () => setMessage(ui.saveError),
          )
        }
      >
        {t.again}
      </button>
      <p role="status" className="text-sm text-text-muted">
        {message}
      </p>
    </section>
  );
}
