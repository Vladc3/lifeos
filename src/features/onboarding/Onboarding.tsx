import { enable } from "@tauri-apps/plugin-autostart";
import { useEffect, useState } from "react";
import { listGoals, type Goal } from "../../db/goals";
import {
  createHabit,
  createNoSpendHabit,
  listHabits,
  type Habit,
} from "../../db/habits";
import { setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { monthOf, todayLocal } from "../../lib/dates";
import { HABIT_TEMPLATES, validateHabitForm } from "../../lib/habitForm";
import { GoalDialog } from "../goals/GoalDialog";
import { HabitDialog } from "../habits/HabitDialog";
import { AccountSettings } from "../settings/AccountSettings";
import { BudgetSetting } from "../settings/BudgetSetting";
import { CategorySettings } from "../settings/CategorySettings";
import { LanguageSetting } from "../settings/LanguageSetting";
import { RecurringSettings } from "../settings/RecurringSettings";
import { CheckinSettings, FinanceSwitch } from "../settings/SettingsScreen";
import { GoalLabel, HabitLabel } from "../CategoryIcon";
import { ScreenList } from "../ScreenIntro";

const t = ui.onboarding;
const STEPS = [
  "language",
  "overview",
  "budget",
  "habits",
  "goal",
  "end",
] as const;

/**
 * ONB-01 to ONB-06 (plan F9, E8): language → overview → budget → habits → goal → end. Every step
 * reuses the forms from Settings, Návyky and Cíle, and saves on its own, so a
 * skipped step writes nothing. Done or skipped, it never shows again.
 */
export function Onboarding(props: {
  db: Db;
  today: string;
  moneyHidden: boolean; // FIN-16
  onMoneyHidden: (hidden: boolean) => void;
  onDone: () => void;
}) {
  const { db, today, moneyHidden } = props;
  const steps = STEPS.filter((s) => !(moneyHidden && s === "goal"));
  const [step, setStep] = useState(0);
  const [autostart, setAutostart] = useState(true); // ONB-05: on by default
  const [error, setError] = useState<string | null>(null);
  const current = steps[step] ?? "end";

  async function finish(skipped: boolean) {
    setError(null);
    try {
      // SYS-02: the OS is the source of truth; a failure must not trap the user.
      if (!skipped && autostart) await enable().catch(() => undefined);
      await setSetting(db, "onboarding_done", "1");
      props.onDone();
    } catch {
      setError(ui.saveError);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-8">
      <header className="space-y-2">
        <p className="label">{t.step(step + 1, steps.length)}</p>
        <h1 className="text-4xl font-semibold tracking-tight">
          {t.titles[current]}
        </h1>
        <p className="text-text-muted">{t.intros[current]}</p>
      </header>

      {current === "language" && <LanguageSetting db={db} renameDefaults />}
      {current === "overview" && <ScreenList />}
      {current === "budget" && (
        <div className="space-y-4">
          <FinanceSwitch
            db={db}
            hidden={moneyHidden}
            onChange={props.onMoneyHidden}
          />
          {!moneyHidden && (
            <>
              <AccountSettings db={db} today={today} />
              <RecurringSettings db={db} today={today} />
              <BudgetSetting db={db} />
              <CategorySettings db={db} today={today} />
            </>
          )}
        </div>
      )}
      {current === "habits" && <HabitsStep db={db} moneyHidden={moneyHidden} />}
      {current === "goal" && <GoalStep db={db} today={today} />}
      {current === "end" && (
        <div className="space-y-6">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={autostart}
              onChange={(e) => setAutostart(e.target.checked)}
            />
            {ui.settings.autostart}
          </label>
          <CheckinSettings db={db} />
        </div>
      )}

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <footer className="glass sticky bottom-4 flex flex-wrap gap-2 p-3">
        {step > 0 && (
          <button
            type="button"
            className="btn ml-auto"
            onClick={() => setStep(step - 1)}
          >
            {t.back}
          </button>
        )}
        <button
          type="button"
          className={`btn btn-primary ${step === 0 ? "ml-auto" : ""}`}
          onClick={() =>
            current === "end" ? void finish(false) : setStep(step + 1)
          }
        >
          {current === "end" ? t.finish : t.next}
        </button>
        {/* Last in Tab order: skipping must not be the first thing Enter hits. */}
        <button
          type="button"
          className="btn order-first"
          onClick={() => void finish(true)}
        >
          {t.skipAll}
        </button>
      </footer>
    </div>
  );
}

/** ONB-03: templates or a custom habit, at most 3 building (CALC-06). */
function HabitsStep(props: { db: Db; moneyHidden: boolean }) {
  const { db, moneyHidden } = props;
  const [habits, setHabits] = useState<Habit[]>([]);
  const [version, setVersion] = useState(0);
  const [custom, setCustom] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    listHabits(db).then(
      (list) => current && setHabits(list),
      () => current && setNotice(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, version]);

  const manual = habits.filter((h) => !h.auto_rule).length;
  const full = manual >= 3;
  const has = (name: string) => habits.some((h) => h.name === name);

  async function add(index: number | "auto") {
    setNotice(null);
    const today = todayLocal(new Date());
    try {
      if (index === "auto") await createNoSpendHabit(db, today);
      else {
        const template = HABIT_TEMPLATES[index];
        const valid = template && validateHabitForm(template);
        if (
          valid?.ok &&
          (await createHabit(db, valid.value, today)) === "limit"
        )
          setNotice(t.habitLimit);
      }
    } catch {
      setNotice(ui.saveError);
    }
    setVersion((v) => v + 1);
  }

  return (
    <section className="space-y-4">
      <ul className="list">
        {HABIT_TEMPLATES.map((template, i) => (
          <li
            key={template.name}
            className="row flex items-center gap-3 px-5 py-3"
          >
            <span className="flex-1">
              <HabitLabel habit={template} />
            </span>
            <button
              type="button"
              className="btn"
              disabled={full || has(template.name)}
              onClick={() => void add(i)}
            >
              {has(template.name) ? t.added : t.add}
            </button>
          </li>
        ))}
        {!moneyHidden && (
          <li className="row flex items-center gap-3 px-5 py-3">
            <span className="flex-1">
              <HabitLabel
                habit={{ icon: "💸", name: ui.habits.autoTemplate }}
              />
              <span className="block text-sm text-text-muted">
                {t.autoNote}
              </span>
            </span>
            <button
              type="button"
              className="btn"
              disabled={habits.some((h) => h.auto_rule)}
              onClick={() => void add("auto")}
            >
              {habits.some((h) => h.auto_rule) ? t.added : t.add}
            </button>
          </li>
        )}
      </ul>
      <button
        type="button"
        className="btn"
        disabled={full}
        onClick={() => setCustom(true)}
      >
        {t.customHabit}
      </button>
      <p
        role={full ? "status" : undefined}
        className={full ? "text-warning" : "text-text-muted"}
      >
        {full ? t.habitLimit : t.habitCount(manual)}
      </p>
      {notice && (
        <p role="alert" className="text-danger">
          {notice}
        </p>
      )}
      {custom && (
        <HabitDialog
          db={db}
          habit={null}
          moneyHidden={moneyHidden}
          onClose={() => setCustom(false)}
          onSaved={() => {
            setCustom(false);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </section>
  );
}

/** ONB-04: optionally the first goal, through the dialog from Cíle. */
function GoalStep({ db, today }: { db: Db; today: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    listGoals(db, monthOf(today)).then(
      (list) => current && setGoals(list),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, today, version]);

  return (
    <section className="space-y-4">
      {goals.length > 0 && (
        <ul className="list">
          {goals.map((goal) => (
            <li key={goal.id} className="px-5 py-3">
              <GoalLabel goal={goal} />
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        {t.addGoal}
      </button>
      {open && (
        <GoalDialog
          db={db}
          today={today}
          goal={null}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setVersion((v) => v + 1);
          }}
          onChanged={() => setVersion((v) => v + 1)}
        />
      )}
    </section>
  );
}
