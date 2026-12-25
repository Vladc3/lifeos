import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { useEffect, useState, type ReactNode } from "react";
import { deleteSetting, getSetting, setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { DEFAULT_TIMES, type CheckinKind } from "../../lib/checkin";
import { MODULES, shortcutOf, type ModuleId } from "../../lib/shortcuts";
import { moveCard, parseLayout, type CardPlace } from "../../lib/todayLayout";
import { CalendarSettings, FirstDaySetting } from "../calendar";
import { notify } from "../notify";
import { UpdateSettings, type Updates } from "../updates";
import { AccountSettings } from "./AccountSettings";
import { BackupSettings } from "./BackupSettings";
import { BudgetSetting } from "./BudgetSetting";
import { CategorySettings } from "./CategorySettings";
import { LanguageSetting } from "./LanguageSetting";
import { PinSettings } from "./PinSettings";
import { RecurringSettings } from "./RecurringSettings";
import { IntroSettings } from "../ScreenIntro";

const TABS = ["general", "today", "money", "calendar", "data"] as const;
export type SettingsTab = (typeof TABS)[number];

// NAS-01: settings by what they are about.
export function SettingsScreen({
  db,
  today,
  updates,
  startTab,
  moneyHidden,
  onMoneyHidden,
}: {
  db: Db;
  today: string;
  updates: Updates;
  startTab: SettingsTab; // a link elsewhere can lead straight to its part
  moneyHidden: boolean;
  onMoneyHidden: (hidden: boolean) => void;
}) {
  const [tab, setTab] = useState(startTab);
  const panels: Record<SettingsTab, ReactNode> = {
    general: (
      <>
        <LanguageSetting db={db} />
        <StartSettings db={db} moneyHidden={moneyHidden} />
        <IntroSettings db={db} />
        <ShortcutList moneyHidden={moneyHidden} />
        <UpdateSettings db={db} updates={updates} />
      </>
    ),
    today: (
      <>
        <TodayCardsSetting db={db} moneyHidden={moneyHidden} />
        <CheckinSettings db={db} />
      </>
    ),
    // FIN-16: without money only the switch that brings it back is left.
    money: (
      <>
        <FinanceSwitch db={db} hidden={moneyHidden} onChange={onMoneyHidden} />
        {!moneyHidden && (
          <>
            <BudgetSetting db={db} />
            <AccountSettings db={db} today={today} />
            <RecurringSettings db={db} today={today} />
            <CategorySettings db={db} today={today} />
          </>
        )}
      </>
    ),
    calendar: (
      <>
        <FirstDaySetting db={db} />
        <CalendarSettings />
      </>
    ),
    data: (
      <>
        <BackupSettings db={db} />
        <PinSettings db={db} />
      </>
    ),
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div
        role="tablist"
        className="glass inline-flex flex-wrap gap-1 rounded-[0.875rem] p-1"
      >
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="settings-panel"
            onClick={() => setTab(id)}
            className="rounded-md px-4 py-1.5 text-text-muted transition-colors duration-150 hover:text-text aria-selected:bg-text/12 aria-selected:text-text"
          >
            {ui.settings.tabs[id]}
          </button>
        ))}
      </div>
      <div
        key={tab}
        role="tabpanel"
        id="settings-panel"
        aria-labelledby={`settings-tab-${tab}`}
        className="stagger space-y-4"
      >
        {panels[tab]}
      </div>
    </div>
  );
}

/** NAS-02: what is on Today and where. Saved at once, like the other switches. */
function TodayCardsSetting(props: { db: Db; moneyHidden: boolean }) {
  const { db, moneyHidden } = props;
  const t = ui.settings;
  const [layout, setLayout] = useState<CardPlace[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getSetting(db, "today_cards").then(
      (saved) => setLayout(parseLayout(saved)),
      () => setFailed(true),
    );
  }, [db]);

  async function save(next: CardPlace[]) {
    setFailed(false);
    setLayout(next);
    try {
      await setSetting(db, "today_cards", JSON.stringify(next));
    } catch {
      setFailed(true);
    }
  }

  // FIN-16: what is not listed must not swallow a move either.
  const listed = (c: CardPlace) =>
    !(moneyHidden && (c.id === "money" || c.id === "goal"));
  const cards = layout?.filter(listed) ?? [];

  function move(id: CardPlace["id"], step: -1 | 1) {
    const rest = layout?.filter((c) => !listed(c)) ?? [];
    const next = [...moveCard(cards, id, step), ...rest];
    void save(parseLayout(JSON.stringify(next))); // puts the columns in order
    // A card that changed its column is drawn anew, the keyboard stays on it.
    requestAnimationFrame(() =>
      document.getElementById(`move-${id}-${step}`)?.focus(),
    );
  }

  return (
    <section aria-labelledby="cards-heading" className="panel space-y-3">
      <h2 id="cards-heading" className="label">
        {t.todayCards}
      </h2>
      {layout &&
        [false, true].map((side) => (
          <div key={String(side)} className="space-y-1">
            <h3 className="text-sm text-text-muted">
              {side ? t.columnRight : t.columnLeft}
            </h3>
            <ul>
              {cards
                .filter((c) => c.side === side)
                .map(({ id, shown }) => (
                  <li key={id} className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={shown}
                        onChange={() =>
                          void save(
                            layout.map((c) =>
                              c.id === id ? { ...c, shown: !shown } : c,
                            ),
                          )
                        }
                      />
                      {t.cards[id]}
                    </label>
                    {([-1, 1] as const).map((step) => (
                      <button
                        key={step}
                        id={`move-${id}-${step}`}
                        type="button"
                        className="btn btn-ghost"
                        aria-label={(step < 0
                          ? ui.goals.moveUp
                          : ui.goals.moveDown)(t.cards[id])}
                        disabled={
                          cards[step < 0 ? 0 : cards.length - 1].id === id &&
                          side === step > 0
                        }
                        onClick={() => move(id, step)}
                      >
                        {step < 0 ? "↑" : "↓"}
                      </button>
                    ))}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      <p className="text-sm text-text-muted">{t.todayCardsHint}</p>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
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
function StartSettings(props: { db: Db; moneyHidden: boolean }) {
  const { db, moneyHidden } = props;
  const [screen, setScreen] = useState<ModuleId>("today"); // NAS-02
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    isEnabled()
      .then(setAutostart)
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    getSetting(db, "start_screen").then(
      (saved) => setScreen(MODULES.find((m) => m === saved) ?? "today"),
      () => undefined,
    );
  }, [db]);

  const [notSaved, setNotSaved] = useState(false);
  async function changeScreen(next: ModuleId) {
    setNotSaved(false);
    setScreen(next);
    try {
      await setSetting(db, "start_screen", next);
    } catch {
      setNotSaved(true);
    }
  }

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
      <label className="block">
        <span className="label">{ui.settings.startScreen}</span>
        <select
          value={screen}
          onChange={(e) => void changeScreen(e.target.value as ModuleId)}
          className="field"
        >
          {MODULES.filter(
            (m) => !(moneyHidden && (m === "finance" || m === "goals")),
          ).map((m) => (
            <option key={m} value={m}>
              {ui.modules[m]}
            </option>
          ))}
        </select>
      </label>
      {notSaved && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
  );
}

/** NFR-08: every shortcut in one place. */
function ShortcutList({ moneyHidden }: { moneyHidden: boolean }) {
  const t = ui.settings.shortcuts;
  const money = (m: ModuleId) => m === "finance" || m === "goals";
  const rows = [
    ...MODULES.filter((m) => !(moneyHidden && money(m))).map((m) => [
      shortcutOf(m),
      ui.modules[m],
    ]),
    ...(moneyHidden ? [] : [["Ctrl+N", t.expense]]),
    ["Ctrl+Shift+N", t.habit],
    ["← ↑ ↓ →", t.days],
    ["Ctrl+Z", t.undo],
    ["Esc", t.close],
  ];
  return (
    <section aria-labelledby="shortcuts-heading" className="panel space-y-3">
      <h2 id="shortcuts-heading" className="label">
        {t.heading}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
        {rows.map(([keys, what]) => (
          <div key={keys} className="contents">
            <dt>
              <kbd className="font-sans text-text-muted">{keys}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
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
  const [tried, setTried] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.all([
      getSetting(db, "checkin_morning"),
      getSetting(db, "checkin_evening"),
      getSetting(db, "checkin_journal"),
    ]).then(
      ([morning, evening, journal]) =>
        current &&
        setTimes({
          morning: morning ?? DEFAULT_TIMES.morning,
          evening: evening ?? DEFAULT_TIMES.evening,
          journal: journal ?? "", // off until asked for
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
      {(["morning", "evening", "journal"] as const).map((kind) => {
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
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          onClick={() =>
            void notify({ title: ui.appName, body: t.tryBody }).then(
              (allowed) => setTried(allowed ? t.trySent : t.tryRefused),
              () => setTried(t.tryRefused),
            )
          }
        >
          {t.tryButton}
        </button>
        <p role="status" className="text-sm text-text-muted">
          {tried}
        </p>
      </div>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
  );
}
