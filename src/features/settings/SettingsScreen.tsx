import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { useEffect, useState } from "react";
import { deleteSetting, getSetting, setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { DEFAULT_TIMES, type CheckinKind } from "../../lib/checkin";
import { CalendarSettings } from "../calendar";
import { UpdateSettings, type Updates } from "../updates";
import { AccountSettings } from "./AccountSettings";
import { BackupSettings } from "./BackupSettings";
import { BudgetSetting } from "./BudgetSetting";
import { CategorySettings } from "./CategorySettings";
import { LanguageSetting } from "./LanguageSetting";
import { PinSettings } from "./PinSettings";
import { RecurringSettings } from "./RecurringSettings";
import { IntroSettings } from "../ScreenIntro";

// Settings in tabs: finance, recurring payments, system (check-ins, backup, PIN).
export function SettingsScreen({
  db,
  today,
  updates,
  moneyHidden,
  onMoneyHidden,
}: {
  db: Db;
  today: string;
  updates: Updates;
  moneyHidden: boolean;
  onMoneyHidden: (hidden: boolean) => void;
}) {
  const [tab, setTab] = useState<"finance" | "recurring" | "system">("finance");
  // FIN-16: without money only System is left, and the switch is right there.
  const tabs = moneyHidden
    ? (["system"] as const)
    : (["finance", "recurring", "system"] as const);
  const shown = moneyHidden ? "system" : tab;

  return (
    <div className="max-w-3xl space-y-4">
      <div
        role="tablist"
        className="glass inline-flex gap-1 rounded-[0.875rem] p-1"
      >
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={shown === id}
            aria-controls="settings-panel"
            onClick={() => setTab(id)}
            className="rounded-md px-4 py-1.5 text-text-muted transition-colors duration-150 hover:text-text aria-selected:bg-text/12 aria-selected:text-text"
          >
            {ui.settings.tabs[id]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="settings-panel"
        aria-labelledby={`settings-tab-${shown}`}
        className="stagger space-y-4"
      >
        {shown === "finance" ? (
          <>
            <BudgetSetting db={db} />
            <AccountSettings db={db} today={today} />
            <CategorySettings db={db} today={today} />
          </>
        ) : shown === "recurring" ? (
          <RecurringSettings db={db} today={today} />
        ) : (
          <>
            <LanguageSetting db={db} />
            <FinanceSwitch
              db={db}
              hidden={moneyHidden}
              onChange={onMoneyHidden}
            />
            <SystemSettings />
            <IntroSettings db={db} />
            <CheckinSettings db={db} />
            <CalendarSettings />
            <BackupSettings db={db} />
            <PinSettings db={db} />
            <UpdateSettings db={db} updates={updates} />
          </>
        )}
      </div>
    </div>
  );
}

/** FIN-16: without money tracking its screen, card and reminders go away; the data stay. */
export function FinanceSwitch(props: {
  db: Db;
  hidden: boolean;
  onChange: (hidden: boolean) => void;
}) {
  const [failed, setFailed] = useState(false);
  async function toggle(hidden: boolean) {
    setFailed(false);
    try {
      await (hidden
        ? setSetting(props.db, "finance_hidden", "1")
        : deleteSetting(props.db, "finance_hidden"));
      props.onChange(hidden);
    } catch {
      setFailed(true);
    }
  }
  return (
    <section className="panel space-y-2">
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={!props.hidden}
          onChange={(event) => void toggle(!event.target.checked)}
        />
        {ui.settings.trackMoney}
      </label>
      <p className="text-sm text-text-muted">{ui.settings.trackMoneyHint}</p>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
  );
}

// SYS-02: the OS is the source of truth, nothing is stored in settings.
function SystemSettings() {
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    isEnabled()
      .then(setAutostart)
      .catch(() => setFailed(true));
  }, []);

  async function toggleAutostart(next: boolean) {
    setFailed(false);
    try {
      await (next ? enable() : disable());
      setAutostart(await isEnabled());
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="panel space-y-3">
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={autostart ?? false}
          disabled={autostart === null}
          onChange={(event) => void toggleAutostart(event.target.checked)}
        />
        {ui.settings.autostart}
      </label>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.settings.autostartError}
        </p>
      )}
    </section>
  );
}

/**
 * HAB-07: check-in times, each can be turned off. Missing key = default time,
 * "" = off (PRD kap. 7). Turning one back on starts from the default time.
 */
export function CheckinSettings({ db }: { db: Db }) {
  const t = ui.settings;
  const [times, setTimes] = useState<Record<CheckinKind, string> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.all([
      getSetting(db, "checkin_morning"),
      getSetting(db, "checkin_evening"),
    ]).then(
      ([morning, evening]) =>
        current &&
        setTimes({
          morning: morning ?? DEFAULT_TIMES.morning,
          evening: evening ?? DEFAULT_TIMES.evening,
        }),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [db]);

  async function save(kind: CheckinKind, value: string) {
    setFailed(false);
    setTimes((old) => old && { ...old, [kind]: value });
    try {
      await setSetting(db, `checkin_${kind}`, value);
    } catch {
      setFailed(true);
    }
  }

  if (!times) return null;
  return (
    <section className="panel space-y-3">
      <h2 className="label">{t.checkins}</h2>
      {(["morning", "evening"] as const).map((kind) => {
        const on = times[kind] !== "";
        return (
          <div key={kind} className="flex flex-wrap items-center gap-3">
            <label className="flex w-48 items-center gap-3">
              <input
                type="checkbox"
                checked={on}
                onChange={(event) =>
                  void save(
                    kind,
                    event.target.checked ? DEFAULT_TIMES[kind] : "",
                  )
                }
              />
              {t.checkin[kind]}
            </label>
            {on && (
              <input
                type="time"
                aria-label={t.checkinTime(t.checkin[kind])}
                value={times[kind]}
                onChange={(event) =>
                  event.target.value && void save(kind, event.target.value)
                }
                className="field mt-0 w-32"
              />
            )}
          </div>
        );
      })}
      <p className="text-sm text-text-muted">{t.checkinHint}</p>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
  );
}
