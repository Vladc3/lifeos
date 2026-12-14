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
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { todayLocal } from "../../lib/dates";
import {
  cellClick,
  dayStatuses,
  habitStreak,
  isLoggable,
  weekSuccesses,
  type DayStatus,
} from "../../lib/habits";

const t = cs.today;
const h = cs.habits;

interface Data {
  habits: Habit[];
  logs: StoredLog[];
  pauses: StoredPause[];
}

const look: Partial<Record<DayStatus, string>> = {
  done: "bg-success text-bg",
  minimum: "bg-warning text-bg",
};
const symbol: Partial<Record<DayStatus, string>> = { done: "✓", minimum: "◐" };

/**
 * DNE-02: today's habits, one click = done, the next = minimum (cellClick).
 * DNE-04: "Nikdy dvakrát" for each habit at risk (CALC-03), automatic included.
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

  useEffect(() => {
    let current = true;
    Promise.all([listHabits(db), listLogs(db, today), listPauses(db)]).then(
      ([habits, logs, pauses]) => current && setData({ habits, logs, pauses }),
      () => current && setError(cs.loadError),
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
      return {
        habit,
        pauses,
        logs,
        status:
          dayStatuses(habit, pauses, logs, today, today, today).get(today) ??
          "unscheduled",
        ...habitStreak(habit, pauses, logs, today),
      };
    });
  type Row = (typeof rows)[number];
  const loggable = rows.filter(
    (row) =>
      !row.habit.auto_rule && isLoggable(row.habit, row.pauses, today, today),
  );

  async function click(row: Row) {
    // "Today" at the moment of the click (council F3): after midnight, reload.
    const now = todayLocal(new Date());
    if (now !== today) return;
    const current = row.logs.find((l) => l.date === now)?.status ?? null;
    const next = cellClick(row.habit, current, now, now, true);
    setError(null);
    try {
      await setLog(db, row.habit.id, now, next.status, next.value, now);
    } catch {
      setError(cs.saveError);
    }
    setVersion((v) => v + 1);
  }

  return (
    <section
      aria-labelledby="habits-heading"
      className="rounded-md border border-border bg-surface p-4"
    >
      <h2 id="habits-heading" className="label">
        {t.habits}
      </h2>
      {data && loggable.length === 0 && (
        <p className="mt-1 text-text-muted">{t.noHabits}</p>
      )}
      <ul className="mt-2 space-y-2">
        {loggable.map((row) => {
          const weekly = row.habit.frequency === "weekly_count";
          return (
            <li key={row.habit.id} className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void click(row)}
                aria-label={h.cell(
                  row.habit.name,
                  t.todayWord,
                  h.status[row.status],
                )}
                className={`size-8 shrink-0 rounded border border-border ${look[row.status] ?? "bg-bg"}`}
              >
                {symbol[row.status] ?? ""}
              </button>
              <span className="flex-1">
                {row.habit.icon} {row.habit.name}
                <span className="block text-sm text-text-muted">
                  {weekly
                    ? t.weekProgress(
                        weekSuccesses(row.logs, today),
                        row.habit.weekly_target ?? 0,
                      )
                    : h.streak(row.streak, false)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {rows
        .filter((row) => row.atRisk)
        .map((row) => (
          <p key={row.habit.id} role="status" className="mt-3 text-warning">
            {t.neverTwice(
              row.habit.name,
              row.habit.frequency === "weekly_count",
            )}
          </p>
        ))}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
