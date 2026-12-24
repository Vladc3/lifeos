import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  archiveHabit,
  listHabits,
  listLogs,
  listPauses,
  pauseHabit,
  restoreHabit,
  resumeHabit,
  setLog,
  syncPhases,
  type Habit,
  type StoredLog,
  type StoredPause,
} from "../../db/habits";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import {
  addDays,
  formatDate,
  formatMonth,
  monthOf,
  shiftMonth,
  todayLocal,
} from "../../lib/dates";
import {
  dayStatuses,
  habitStreak,
  cellClick,
  isLoggable,
} from "../../lib/habits";
import { limitMessage } from "./HabitDialog";
import { formatValue, sumValues } from "../../lib/habitValue";
import { ValueDialog } from "./ValueDialog";
import { cellLook } from "./cellLook";
import { habitRows } from "./habitRows";
import { HabitStats } from "./HabitStats";
import { HabitLabel } from "../CategoryIcon";
import { deleteHabit } from "../../db/remove";
import { DeleteButton } from "../DeleteButton";

const t = ui.habits;

interface Data {
  habits: Habit[];
  logs: StoredLog[];
  pauses: StoredPause[];
}

/** HAB-03 matrix, HAB-04 streak. All rules come from src/lib/habits.ts. */
export function HabitsScreen(props: {
  db: Db;
  dataVersion: number;
  onAdd: () => void;
  onEdit: (habit: Habit) => void;
}) {
  const { db, dataVersion } = props;
  const today = todayLocal(new Date());
  const [month, setMonth] = useState(() => monthOf(today));
  const [data, setData] = useState<Data | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  // HAB-06 / P4: shown once, the phase change is stored only once.
  const [established, setEstablished] = useState<string[]>([]);
  // Tab into the matrix lands on today: the day logged most often.
  const [focus, setFocus] = useState<[number, number]>(() => [
    0,
    Number(today.slice(8)) - 1,
  ]);
  const grid = useRef<HTMLTableElement>(null);
  // A count/duration day asks for the real number (UX-01).
  const [valueFor, setValueFor] = useState<{
    row: Row;
    date: string;
  } | null>(null);

  useEffect(() => {
    let current = true;
    // CALC-05 first, so the matrix and the limit read the current phase.
    async function load() {
      const names = await syncPhases(db, todayLocal(new Date()));
      const [habits, logs, pauses] = await Promise.all([
        listHabits(db),
        listLogs(db, todayLocal(new Date())),
        listPauses(db),
      ]);
      // Before the current check: the phase is stored only once, so a cancelled
      // load (StrictMode runs this twice) must not lose the one-time notice.
      if (names.length > 0) setEstablished((shown) => [...shown, ...names]);
      if (current) setData({ habits, logs, pauses });
    }
    load().catch(() => current && setNotice(ui.loadError));
    return () => {
      current = false;
    };
  }, [db, dataVersion, version]);

  // In a narrow window the end of the month is behind the edge: start at today.
  const shown = data !== null;
  useEffect(() => {
    const day = grid.current?.querySelector<HTMLElement>("th[data-today]");
    const box = grid.current?.parentElement;
    if (day && box) box.scrollLeft = day.offsetLeft - box.clientWidth / 2;
  }, [shown, month]);

  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);

  // With archived ones: archiving must not improve past months (plan F6, G2).
  const all = habitRows(data);
  const rows = all
    .filter((row) => !row.habit.archived_at)
    .map((row) => ({
      ...row,
      statuses: dayStatuses(
        row.habit,
        row.pauses,
        row.logs,
        first,
        last,
        today,
      ),
      ...habitStreak(row.habit, row.pauses, row.logs, today),
    }));

  type Row = (typeof rows)[number];

  const isPaused = (row: Row) => row.pauses.some((p) => p.end_date === null);

  // HAB-02 actions. Resume and restore may hit the limit (CALC-06, P7).
  async function act(action: () => Promise<unknown>) {
    setNotice(null);
    const today = todayLocal(new Date());
    try {
      const names = await syncPhases(db, today);
      if (names.length > 0) setEstablished((shown) => [...shown, ...names]);
      if ((await action()) === "limit")
        setNotice(await limitMessage(db, today));
      setVersion((v) => v + 1);
    } catch {
      setNotice(ui.saveError);
    }
  }

  async function cycle(row: Row, date: string) {
    // "Today" at the moment of the click, not of the render (council F3).
    const now = todayLocal(new Date());
    const { habit } = row;
    // HAB-10: computed from expenses, never by hand.
    if (habit.auto_rule || !isLoggable(habit, row.pauses, date, now)) return;
    if (habit.type !== "check" && date <= now) {
      setValueFor({ row, date });
      return;
    }
    const current = row.logs.find((l) => l.date === date)?.status ?? null;
    const { status: next, value } = cellClick(habit, current, date, now);
    setNotice(null);
    try {
      await setLog(db, habit.id, date, next, value);
      setVersion((v) => v + 1);
    } catch {
      setNotice(ui.saveError);
    }
  }

  // The focused cell may vanish (shorter month, archived row): keep one Tab stop.
  const focusRow = Math.min(focus[0], Math.max(rows.length - 1, 0));
  const focusColumn = Math.min(focus[1], days.length - 1);

  // Roving tabindex: one Tab stop for the whole matrix, arrows move inside.
  function onGridKey(event: KeyboardEvent) {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const r = Math.max(0, Math.min(rows.length - 1, focusRow + move[0]));
    const c = Math.max(0, Math.min(days.length - 1, focusColumn + move[1]));
    setFocus([r, c]);
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-cell="${r}-${c}"]`)
      ?.focus();
  }

  return (
    <div className="stagger space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          aria-label={ui.finance.previousMonth}
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
        >
          ‹
        </button>
        <h2 className="min-w-40 text-center text-2xl font-semibold">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className="btn"
          aria-label={ui.finance.nextMonth}
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
        >
          ›
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto"
          onClick={props.onAdd}
        >
          {t.add}
        </button>
      </div>

      {established.map((name) => (
        <p key={name} role="status" className="text-success">
          {t.establishedNotice(name)}
        </p>
      ))}
      {notice && (
        <p role="alert" className="text-danger">
          {notice}
        </p>
      )}

      {data && rows.length === 0 && (
        <p className="text-text-muted">{t.empty}</p>
      )}

      {all.length > 0 && <HabitStats rows={all} month={month} today={today} />}

      {rows.length > 0 && (
        <div className="panel bg-surface bg-none">
          {/* Opaque name column: the days scroll under it. */}
          <div className="overflow-x-auto rounded-md">
            <table
              ref={grid}
              aria-label={t.matrix}
              onKeyDown={onGridKey}
              className="border-separate border-spacing-0.5"
            >
              <thead>
                <tr>
                  <th className="sticky left-0 z-1 bg-surface" />
                  {days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      data-today={day === today ? "" : undefined}
                      className={`w-7 text-xs font-normal ${day === today ? "text-text" : "text-text-muted"}`}
                    >
                      {Number(day.slice(8))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, r) => (
                  <tr key={row.habit.id} className="row hover:bg-transparent">
                    <th
                      scope="row"
                      className="sticky left-0 z-1 bg-surface py-1 pr-4 pl-2 text-left font-normal whitespace-nowrap"
                    >
                      <span>
                        <HabitLabel habit={row.habit} />
                      </span>
                      <span className="grid text-sm *:[grid-area:1/1]">
                        <span className="streak text-text-muted">
                          {t.streak(
                            row.streak,
                            row.habit.frequency === "weekly_count",
                          )}
                          {row.habit.type !== "check" && (
                            <span>
                              {" "}
                              ·{" "}
                              {formatValue(
                                sumValues(row.logs, first, last),
                                row.habit.unit,
                              )}
                            </span>
                          )}
                          {row.atRisk && (
                            <span className="text-warning"> · {t.atRisk}</span>
                          )}
                          {row.habit.phase === "established" && (
                            <span className="text-success">
                              {" "}
                              · {t.established}
                            </span>
                          )}
                          {isPaused(row) && <span> · {t.paused}</span>}
                          {row.habit.auto_rule && <span> · {t.auto}</span>}
                        </span>
                        <span className="quiet flex gap-3">
                          <button
                            type="button"
                            className="underline"
                            onClick={() => props.onEdit(row.habit)}
                          >
                            {t.edit}
                          </button>
                          <button
                            type="button"
                            className="underline"
                            onClick={() => {
                              const today = todayLocal(new Date());
                              void act(() =>
                                isPaused(row)
                                  ? resumeHabit(db, row.habit.id, today)
                                  : pauseHabit(db, row.habit.id, today),
                              );
                            }}
                          >
                            {isPaused(row) ? t.resume : t.pause}
                          </button>
                          <button
                            type="button"
                            className="underline"
                            onClick={() =>
                              void act(() =>
                                archiveHabit(
                                  db,
                                  row.habit.id,
                                  todayLocal(new Date()),
                                ),
                              )
                            }
                          >
                            {t.archive}
                          </button>
                          <DeleteButton
                            className="underline"
                            name={row.habit.name}
                            warning={ui.remove.habit}
                            onDelete={() =>
                              act(() => deleteHabit(db, row.habit.id))
                            }
                          />
                        </span>
                      </span>
                    </th>
                    {days.map((day, c) => {
                      const status = row.statuses.get(day) ?? "unscheduled";
                      const look = cellLook[status];
                      const value = row.logs.find((l) => l.date === day)?.value;
                      const short =
                        value == null
                          ? ""
                          : formatValue(Math.round(value * 10) / 10, null);
                      return (
                        <td key={day}>
                          <button
                            type="button"
                            data-cell={`${r}-${c}`}
                            tabIndex={
                              focusRow === r && focusColumn === c ? 0 : -1
                            }
                            onFocus={() => setFocus([r, c])}
                            onClick={() => void cycle(row, day)}
                            aria-label={t.cell(
                              row.habit.name,
                              formatDate(day),
                              value != null
                                ? formatValue(value, row.habit.unit)
                                : t.status[status],
                            )}
                            aria-disabled={
                              row.habit.auto_rule ? true : undefined
                            }
                            className={`size-7 rounded-sm text-sm transition-[scale,background-color] duration-150 active:scale-90 ${look.className} ${day === today ? "ring-1 ring-text-muted" : ""} ${row.habit.auto_rule ? "cursor-default" : ""}`}
                          >
                            {short && short.length < 5 ? (
                              <span className="text-xs">{short}</span>
                            ) : (
                              look.symbol
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && data.habits.some((h) => h.archived_at) && (
        <section className="space-y-2">
          <h3 className="label">{t.archivedList}</h3>
          <ul className="list">
            {data.habits
              .filter((h) => h.archived_at)
              .map((habit) => (
                <li
                  key={habit.id}
                  className="row flex items-center gap-3 px-5 py-3"
                >
                  <span className="flex-1">
                    <HabitLabel habit={habit} />
                  </span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      void act(() =>
                        restoreHabit(db, habit.id, todayLocal(new Date())),
                      )
                    }
                  >
                    {t.restore}
                  </button>
                  <DeleteButton
                    name={habit.name}
                    warning={ui.remove.habit}
                    onDelete={() => act(() => deleteHabit(db, habit.id))}
                  />
                </li>
              ))}
          </ul>
        </section>
      )}

      {valueFor && (
        <ValueDialog
          db={db}
          habit={valueFor.row.habit}
          date={valueFor.date}
          log={valueFor.row.logs.find((l) => l.date === valueFor.date)}
          onClose={() => setValueFor(null)}
          onSaved={() => {
            setValueFor(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
