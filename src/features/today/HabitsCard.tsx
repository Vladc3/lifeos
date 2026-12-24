import { useEffect, useState } from "react";
import {
  listHabits,
  listLogs,
  listPauses,
  setLog,
  type Habit,
  type StoredLog,
  type StoredPause,
} from "../../db/habits";
import { ProgressRing } from "../goals/GoalsScreen";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { addDays, todayLocal, weekStart } from "../../lib/dates";
import {
  cellClick,
  dayStatuses,
  habitStreak,
  isLoggable,
  needsToday,
  weekAmount,
  weekGoal,
  type DayStatus,
} from "../../lib/habits";
import { formatValue, sumValues } from "../../lib/habitValue";
import { ValueDialog } from "../habits/ValueDialog";
import { HabitLabel } from "../CategoryIcon";

const t = ui.today;
const h = ui.habits;

interface Data {
  habits: Habit[];
  logs: StoredLog[];
  pauses: StoredPause[];
}

const look: Partial<Record<DayStatus, string>> = {
  done: "border-transparent bg-success text-bg",
  minimum: "border-transparent bg-warning text-bg",
};
const dot: Partial<Record<DayStatus, string>> = {
  done: "bg-success",
  minimum: "bg-warning",
  missed: "bg-danger/70",
};

interface Row {
  habit: Habit;
  pauses: StoredPause[];
  logs: StoredLog[];
  week: DayStatus[];
  status: DayStatus;
  streak: number;
  atRisk: boolean;
}

/**
 * DNE-02: today's habits, one click = done, the next = minimum (cellClick).
 * DNE-04: a hint for each habit at risk (CALC-03) that can be done today.
 */
export function HabitsCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
}) {
  const { db, today, dataVersion } = props;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [valueFor, setValueFor] = useState<Row | null>(null);

  useEffect(() => {
    let current = true;
    Promise.all([listHabits(db), listLogs(db, today), listPauses(db)]).then(
      ([habits, logs, pauses]) => current && setData({ habits, logs, pauses }),
      () => current && setError(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, today, dataVersion, version]);

  const rows = (data?.habits ?? [])
    .filter((habit) => !habit.archived_at)
    .map((habit) => {
      const pauses = data?.pauses.filter((p) => p.habit_id === habit.id) ?? [];
      const logs = data?.logs.filter((l) => l.habit_id === habit.id) ?? [];
      const from = addDays(today, -6);
      const week = dayStatuses(habit, pauses, logs, from, today, today);
      return {
        habit,
        pauses,
        logs,
        week: [...week.values()],
        status: week.get(today) ?? "unscheduled",
        ...habitStreak(habit, pauses, logs, today),
      };
    });
  const loggable = rows.filter(
    (row) =>
      !row.habit.auto_rule && isLoggable(row.habit, row.pauses, today, today),
  );

  const needs = (row: Row) =>
    !row.habit.auto_rule && needsToday(row.habit, row.pauses, row.logs, today);
  const planned = loggable.filter((row) => row.status !== "rest");
  const done = planned.filter((row) => !needs(row)).length;

  async function click(row: Row) {
    // "Today" at the moment of the click (council F3): after midnight, reload.
    const now = todayLocal(new Date());
    if (now !== today) return;
    const current = row.logs.find((l) => l.date === now)?.status ?? null;
    const next = cellClick(row.habit, current, now, now, true);
    setError(null);
    try {
      await setLog(db, row.habit.id, now, next.status, next.value);
    } catch {
      setError(ui.saveError);
    }
    setVersion((v) => v + 1);
  }

  return (
    <section aria-labelledby="habits-heading" className="panel">
      <div className="flex items-center justify-between gap-4">
        <h2 id="habits-heading" className="label">
          {t.habits}
        </h2>
        {planned.length > 0 && (
          <span className="flex items-center gap-2 text-sm">
            {t.habitsDone(done, planned.length)}
            <ProgressRing
              percent={Math.round((done / planned.length) * 100)}
              over={false}
              className="size-6"
            />
          </span>
        )}
      </div>
      {data && loggable.length === 0 && (
        <p className="mt-1 text-text-muted">{t.noHabits}</p>
      )}
      <ul className="mt-3 space-y-1">
        {loggable.map((row) => {
          const weekly = row.habit.frequency === "weekly_count";
          const logged = row.logs.find((l) => l.date === today)?.value;
          return (
            <li key={row.habit.id} className="flex items-center gap-4 py-1.5">
              <button
                type="button"
                // How many cigarettes is never one click: ask for the number.
                onClick={() =>
                  row.habit.at_most || row.habit.per_week
                    ? setValueFor(row)
                    : void click(row)
                }
                aria-label={h.cell(
                  row.habit.name,
                  t.todayWord,
                  h.status[row.status],
                )}
                className={`check grid size-10 shrink-0 place-items-center rounded-md border transition-[scale,background-color] duration-150 active:scale-90 ${look[row.status] ?? "border-text/20 bg-bg/40 hover:border-text/45"}`}
              >
                {(row.status === "done" || row.status === "minimum") && (
                  <svg
                    key={row.status}
                    viewBox="0 0 16 16"
                    aria-hidden
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path
                      d={
                        row.status === "done" ? "M3 8.5l3.2 3.2L13 5" : "M4 8h8"
                      }
                    />
                  </svg>
                )}
              </button>
              <span className="min-w-0 flex-1">
                <HabitLabel habit={row.habit} />
                <span className="block text-sm text-text-muted">
                  {weekly
                    ? t.weekProgress(
                        formatValue(
                          weekAmount(row.habit, row.logs, today),
                          null,
                        ),
                        formatValue(
                          weekGoal(row.habit),
                          row.habit.per_week ? row.habit.unit : null,
                        ),
                      )
                    : h.streak(row.streak, false)}
                  {row.habit.type !== "check" && !row.habit.per_week && (
                    <>
                      {" · "}
                      {/* A weekly habit already says "this week" before it. */}
                      {(row.habit.frequency === "weekly_count"
                        ? String
                        : t.weekSum)(
                        formatValue(
                          sumValues(row.logs, weekStart(today), today),
                          row.habit.unit,
                        ),
                      )}
                    </>
                  )}
                </span>
              </span>
              {row.habit.type !== "check" && (
                <button
                  type="button"
                  className="btn"
                  aria-label={`${row.habit.name}: ${h.value(row.habit.unit)}`}
                  onClick={() => setValueFor(row)}
                >
                  {logged != null
                    ? formatValue(logged, row.habit.unit)
                    : t.enterValue}
                </button>
              )}
              {/* The last 7 days; the matrix on Návyky says them in words. */}
              <span aria-hidden className="flex gap-1">
                {row.week.map((status, i) => (
                  <span
                    key={i}
                    className={`h-5 w-1.5 rounded-full transition-colors duration-200 ${dot[status] ?? "bg-text/10"}`}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      {rows
        .filter((row) => row.atRisk && needs(row))
        .map((row) => (
          <p
            key={row.habit.id}
            role="status"
            className="mt-3 text-sm text-text-muted"
          >
            {t.neverTwice(
              row.habit.name,
              row.habit.frequency === "weekly_count",
            )}
          </p>
        ))}
      {valueFor && (
        <ValueDialog
          db={db}
          habit={valueFor.habit}
          date={today}
          log={valueFor.logs.find((l) => l.date === today)}
          onClose={() => setValueFor(null)}
          onSaved={() => {
            setValueFor(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
