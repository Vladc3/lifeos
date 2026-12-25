import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { openDb } from "./db";
import type { Habit } from "./db/habits";
import { shouldOnboard } from "./db/onboarding";
import { getSetting } from "./db/settings";
import type { Db } from "./db/types";
import { Ambient } from "./features/Ambient";
import { FinanceScreen } from "./features/finance/FinanceScreen";
import {
  TransactionDialog,
  type TransactionDialogState,
} from "./features/finance/TransactionDialog";
import { GoalsScreen } from "./features/goals/GoalsScreen";
import { HabitDialog } from "./features/habits/HabitDialog";
import { HabitsScreen } from "./features/habits/HabitsScreen";
import { JournalScreen } from "./features/journal/JournalScreen";
import { PlannerScreen } from "./features/planner/PlannerScreen";
import { ReviewScreen } from "./features/review/ReviewScreen";
import { BackupSettings } from "./features/settings/BackupSettings";
import {
  SettingsScreen,
  type SettingsTab,
} from "./features/settings/SettingsScreen";
import { TitleBar } from "./features/TitleBar";
import { NewsPopup, UpdatePopup, useUpdates } from "./features/updates";
import { useAutoBackup } from "./features/useAutoBackup";
import { ModuleIcon } from "./features/ModuleIcon";
import { LockScreen } from "./features/lock/LockScreen";
import { Onboarding } from "./features/onboarding/Onboarding";
import { TodayScreen } from "./features/today/TodayScreen";
import { useCheckins } from "./features/today/useCheckins";
import { ui } from "./i18n";
import { todayLocal } from "./lib/dates";
import {
  MODULES,
  isNewHabitShortcut,
  isNewTransactionShortcut,
  moduleForShortcut,
  shortcutOf,
  type ModuleId,
} from "./lib/shortcuts";
import { ScreenIntro } from "./features/ScreenIntro";

// FIN-16: the goals are about money too.
const MONEY: ModuleId[] = ["finance", "goals"];

/**
 * The gate: opens the DB and, with a PIN set (NFR-06), shows nothing else until
 * it is entered. Check-ins run here, so they come from a locked app too.
 */
export default function App() {
  return (
    <Ambient>
      <TitleBar />
      <Gate />
    </Ambient>
  );
}

function Gate() {
  const [db, setDb] = useState<Db | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  // null = no lock, undefined = not known yet, so nothing is shown.
  const [pinHash, setPinHash] = useState<string | null | undefined>(undefined);

  // openDb() is cached, so every caller gets the same instance.
  useEffect(() => {
    openDb()
      .then(async (db) => {
        setPinHash(await getSetting(db, "pin_hash"));
        setDb(db);
      })
      .catch((error: unknown) => setDbError(String(error)));
  }, []);

  useCheckins(db, typeof pinHash === "string");
  useAutoBackup(db);

  if (dbError)
    return (
      <main className="mx-auto max-w-2xl space-y-8 p-8">
        <div
          role="alert"
          className="rounded-md border border-danger p-4 text-danger"
        >
          <p className="font-semibold">{ui.dbError}</p>
          <p className="mt-1 text-sm text-text-muted">{dbError}</p>
        </div>
        <BackupSettings db={null} />
      </main>
    );
  if (!db) return null;
  if (pinHash)
    return <LockScreen hash={pinHash} onUnlock={() => setPinHash(null)} />;
  return <Shell db={db} />;
}

/** The app itself: navigation, screens, dialogs and shortcuts. */
function Shell({ db }: { db: Db }) {
  const [active, setActive] = useState<ModuleId>("today");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [dialog, setDialog] = useState<TransactionDialogState | null>(null);
  // HAB-01 new habit ("new") or HAB-02 edit (the habit), null = closed.
  const [habitDialog, setHabitDialog] = useState<Habit | "new" | null>(null);
  // Bumped after every save, so screens reload their data (plan F2, E9).
  const [dataVersion, setDataVersion] = useState(0);
  // Read on every render: a window left open overnight gets the new day.
  const today = todayLocal(new Date());

  // FIN-16: read again after the wizard and after a change in Settings.
  const [moneyHidden, setMoneyHidden] = useState(false);
  useEffect(() => {
    getSetting(db, "finance_hidden").then(
      (value) => setMoneyHidden(value !== null),
      () => undefined,
    );
  }, [db, dataVersion]);
  const modules = MODULES.filter((m) => !(moneyHidden && MONEY.includes(m)));

  // NAS-02: the screen to start on. Only once, at the start.
  useEffect(() => {
    const back = sessionStorage.getItem("back"); // LanguageSetting
    sessionStorage.removeItem("back");
    Promise.all([
      back ?? getSetting(db, "start_screen"),
      getSetting(db, "finance_hidden"),
    ]).then(
      ([saved, hidden]) => {
        const start = MODULES.find((m) => m === saved);
        if (start && !(hidden && MONEY.includes(start))) setActive(start);
      },
      () => undefined,
    );
  }, [db]);

  // ONB-01: the wizard only for an empty DB (R2); null = not known yet.
  const [onboarding, setOnboarding] = useState<boolean | null>(null);
  const [fresh, setFresh] = useState(false); // the wizard has just ended
  useEffect(() => {
    shouldOnboard(db).then(setOnboarding, () => setOnboarding(false));
  }, [db]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // E9: no shortcuts while any dialog is open (transaction or category).
      if (document.querySelector("dialog[open]")) return;
      if (isNewHabitShortcut(event)) {
        event.preventDefault();
        setHabitDialog("new");
        return;
      }
      if (isNewTransactionShortcut(event)) {
        event.preventDefault();
        if (!moneyHidden) setDialog({ mode: "new", kind: "expense" });
        return;
      }
      const target = moduleForShortcut(event);
      if (!target || (moneyHidden && MONEY.includes(target))) return;
      event.preventDefault();
      setSettingsTab("general");
      setActive(target);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moneyHidden]);

  // SYS-01 "Nový výdaj" from the tray (plan F2, E8). Rust stores the click,
  // so taking it after listen() also catches a click from before the app loaded.
  useEffect(() => {
    const take = () =>
      invoke<boolean>("take_new_expense").then(
        (requested) =>
          requested &&
          // Never replace or cover an open dialog: an edit would turn into a duplicate.
          !document.querySelector("dialog[open]") &&
          setDialog({ mode: "new", kind: "expense" }),
        () => undefined, // not in Tauri (npm run dev in a browser)
      );
    const unlisten = listen("new-expense", () => void take());
    unlisten.then(take, () => undefined);
    return () =>
      void unlisten.then(
        (stop) => stop(),
        () => undefined,
      );
  }, []);

  // The app lives in the tray for days: coming back reloads the data and
  // generates the payments that came due meanwhile (plan F4, E2).
  useEffect(() => {
    const refresh = () => setDataVersion((v) => v + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  // NFR-05: a restore that failed during the start must not go unnoticed.
  const [restoreFailed, setRestoreFailed] = useState(false);
  useEffect(() => {
    invoke<boolean>("restore_failed").then(setRestoreFailed, () => undefined);
  }, []);

  const updates = useUpdates(db);

  // HAB-07: a click on a check-in makes Rust show the window and emit this.
  useEffect(() => {
    const unlisten = listen("open-today", () => setActive("today"));
    return () =>
      void unlisten.then(
        (stop) => stop(),
        () => undefined, // not in Tauri
      );
  }, []);

  const changed = () => setDataVersion((v) => v + 1);

  if (onboarding === null) return null; // one short read, no flash of Dnes
  if (onboarding)
    return (
      <main className="screen overflow-auto">
        <Onboarding
          db={db}
          today={today}
          moneyHidden={moneyHidden}
          onMoneyHidden={setMoneyHidden}
          onDone={() => {
            setOnboarding(false);
            setFresh(true);
            setActive("today");
            changed();
          }}
        />
      </main>
    );

  return (
    <div className="screen grid grid-cols-[13.5rem_1fr]">
      {/* One at a time: a waiting update goes first. */}
      {updates.update && !updates.hidden ? (
        <UpdatePopup updates={updates} />
      ) : (
        <NewsPopup db={db} fresh={fresh} />
      )}
      <nav aria-label={ui.nav} className="glass m-3 mr-0 p-3">
        <p className="px-3 pt-2 pb-4 font-semibold tracking-tight in-data-[os=windows]:hidden">
          {ui.appName}
        </p>
        <div className="relative flex flex-col gap-1">
          {/* One light plate that slides to the open module. */}
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-10 rounded-md bg-text/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] transition-transform duration-250 ease-out"
            style={{
              transform: `translateY(${modules.indexOf(active) * 2.75}rem)`,
            }}
          />
          {modules.map((module) => (
            <button
              key={module}
              type="button"
              aria-current={module === active ? "page" : undefined}
              onClick={() => {
                setSettingsTab("general");
                setActive(module);
              }}
              className={`group relative flex h-10 items-center gap-3 rounded-md pr-3 text-left text-text-muted transition-colors duration-150 hover:text-text aria-[current=page]:text-text ${module === "goals" ? "pl-11" : "pl-3"}`}
            >
              {/* The goals are about money: a branch of Finance above them. */}
              {module === "goals" && (
                <span
                  aria-hidden
                  className="absolute -top-1.5 left-5.5 h-6.5 w-3 rounded-bl-md border-b border-l border-text/20"
                />
              )}
              <ModuleIcon module={module} />
              <span className="flex-1">{ui.modules[module]}</span>
              <kbd className="font-sans text-xs text-text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                {shortcutOf(module)}
              </kbd>
            </button>
          ))}
        </div>
      </nav>
      {/* key: every module opens at its top, not where the last one was scrolled */}
      <main key={active} className="overflow-auto px-6 pt-7 pb-10">
        <div className="mx-auto max-w-6xl">
          {restoreFailed && (
            <p
              role="alert"
              className="mb-6 rounded-md border border-danger p-4 text-danger"
            >
              {ui.backup.restoreFailed}
            </p>
          )}
          {/* Dnes has its own, with the date */}
          {active !== "today" && (
            <h1 className="mb-5 text-3xl font-semibold tracking-tight">
              {ui.modules[active]}
            </h1>
          )}
          <ScreenIntro db={db} module={active} moneyHidden={moneyHidden} />
          {active === "today" ? (
            <TodayScreen
              db={db}
              today={today}
              dataVersion={dataVersion}
              moneyHidden={moneyHidden}
              onNewExpense={() => setDialog({ mode: "new", kind: "expense" })}
              onOpenFinance={() => setActive("finance")}
              onEdit={(transaction) => setDialog({ mode: "edit", transaction })}
              onOpenGoals={() => setActive("goals")}
              onOpenReview={() => setActive("review")}
              onOpenCalendar={() => setActive("calendar")}
            />
          ) : active === "calendar" ? (
            <PlannerScreen
              db={db}
              today={today}
              dataVersion={dataVersion}
              moneyHidden={moneyHidden}
            />
          ) : active === "finance" ? (
            <FinanceScreen
              db={db}
              today={today}
              dataVersion={dataVersion}
              onNew={() => setDialog({ mode: "new", kind: "expense" })}
              onEdit={(transaction) => setDialog({ mode: "edit", transaction })}
              onEditTransfer={(transfer) =>
                setDialog({ mode: "edit-transfer", transfer })
              }
              onChanged={changed}
              onOpenSettings={() => {
                setSettingsTab("money");
                setActive("settings");
              }}
            />
          ) : active === "habits" ? (
            <HabitsScreen
              db={db}
              dataVersion={dataVersion}
              onAdd={() => setHabitDialog("new")}
              onEdit={(habit) => setHabitDialog(habit)}
            />
          ) : active === "goals" ? (
            <GoalsScreen db={db} today={today} dataVersion={dataVersion} />
          ) : active === "review" ? (
            <ReviewScreen
              db={db}
              today={today}
              dataVersion={dataVersion}
              moneyHidden={moneyHidden}
            />
          ) : active === "journal" ? (
            <JournalScreen
              db={db}
              today={today}
              dataVersion={dataVersion}
              moneyHidden={moneyHidden}
            />
          ) : (
            <SettingsScreen
              db={db}
              today={today}
              updates={updates}
              startTab={settingsTab}
              moneyHidden={moneyHidden}
              onMoneyHidden={setMoneyHidden}
            />
          )}
        </div>
      </main>
      {habitDialog && (
        <HabitDialog
          key={habitDialog === "new" ? "new" : `edit-${habitDialog.id}`}
          db={db}
          habit={habitDialog === "new" ? null : habitDialog}
          moneyHidden={moneyHidden}
          onClose={() => setHabitDialog(null)}
          onSaved={() => {
            setHabitDialog(null);
            changed();
          }}
        />
      )}
      {dialog && (
        <TransactionDialog
          key={dialog.mode}
          db={db}
          state={dialog}
          today={today}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
    </div>
  );
}
