import { ui } from "../i18n";
import { addDays } from "../lib/dates";
import {
  noSpendLogs,
  reachesEstablished,
  type Frequency,
  type HabitLog,
  type LogStatus,
  type Pause,
} from "../lib/habits";
import type { Db } from "./types";

export type HabitType = "check" | "count" | "duration";

export interface HabitInput {
  name: string;
  icon: string;
  identity: string | null;
  type: HabitType;
  target_value: number | null;
  unit: string | null;
  frequency: Frequency;
  days_mask: number | null;
  weekly_target: number | null;
  anchor: string | null;
  min_version: string | null;
  min_value: number | null;
  at_most?: number; // HAB-11: 1 = the target is a ceiling, 0 = a goal to reach
  per_week?: number; // HAB-12: 1 = the target is a total for the week
  remind_at?: string | null; // HAB-13: "HH:MM"
}

export interface Habit extends HabitInput {
  id: number;
  phase: "building" | "established";
  start_date: string;
  archived_at: string | null;
  /** HAB-10: computed from transactions, never logged by hand. */
  auto_rule: "no_spend" | null;
}

export type StoredLog = HabitLog & { habit_id: number };
export type StoredPause = Pause & { habit_id: number };

const COLUMNS =
  "name, icon, identity, type, target_value, unit, frequency, days_mask, weekly_target, anchor, min_version, min_value, at_most, per_week, remind_at";

// CALC-06: active (not archived, not paused) manual habits in the building phase.
const BUILDING_COUNT = `(SELECT count(*) FROM habits h
  WHERE h.phase = 'building' AND h.archived_at IS NULL AND h.auto_rule IS NULL
  AND NOT EXISTS (SELECT 1 FROM habit_pauses p WHERE p.habit_id = h.id AND p.end_date IS NULL))`;

export function listHabits(db: Db): Promise<Habit[]> {
  return db.select<Habit[]>(
    // Time is always in minutes, also when the unit was left empty.
    `SELECT id, ${COLUMNS.replace("unit", "coalesce(unit, CASE type WHEN 'duration' THEN 'min' END) AS unit")}, phase, start_date, archived_at, auto_rule FROM habits ORDER BY id`,
  );
}

/** CALC-06, for a word before the form is filled in. createHabit decides. */
export async function buildingFull(db: Db): Promise<boolean> {
  const [row] = await db.select<{ n: number }[]>(
    `SELECT ${BUILDING_COUNT} AS n`,
  );
  return (row?.n ?? 0) >= 3;
}

/**
 * HAB-01. One conditional INSERT, so the limit of 3 building habits (CALC-06)
 * holds even with plugin-sql's pool, where BEGIN/COMMIT is not safe (PRD Q6).
 */
export async function createHabit(
  db: Db,
  input: HabitInput,
  today: string,
): Promise<number | "limit"> {
  const result = await db.execute(
    `INSERT INTO habits (${COLUMNS}, start_date)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
     WHERE ${BUILDING_COUNT} < 3`,
    [
      input.name,
      input.icon,
      input.identity,
      input.type,
      input.target_value,
      input.unit,
      input.frequency,
      input.days_mask,
      input.weekly_target,
      input.anchor,
      input.min_version,
      input.min_value,
      input.at_most ?? 0,
      input.per_week ?? 0,
      input.remind_at ?? null,
      today,
    ],
  );
  return result.rowsAffected === 0 ? "limit" : (result.lastInsertId as number);
}

/** HAB-10: the automatic habit, outside the limit (CALC-06). Only one, ever. */
export async function createNoSpendHabit(
  db: Db,
  today: string,
): Promise<number | "exists"> {
  const result = await db.execute(
    `INSERT INTO habits (name, icon, type, frequency, start_date, auto_rule)
     SELECT $2, '💸', 'check', 'daily', $1, 'no_spend'
     WHERE NOT EXISTS (SELECT 1 FROM habits WHERE auto_rule = 'no_spend')`,
    [today, ui.habits.autoName],
  );
  return result.rowsAffected === 0 ? "exists" : (result.lastInsertId as number);
}

/**
 * All logs: a "never twice" streak can reach back to the habit's start.
 * HAB-10 (plan F3): the automatic habit's logs are computed here from manual
 * expenses (CALC-10), so the matrix, streaks and Dnes read them like any other.
 */
export async function listLogs(db: Db, today: string): Promise<StoredLog[]> {
  const [stored, auto] = await Promise.all([
    db.select<StoredLog[]>(
      "SELECT habit_id, date, status, value FROM habit_logs ORDER BY habit_id, date",
    ),
    db.select<{ id: number; start_date: string }[]>(
      "SELECT id, start_date FROM habits WHERE auto_rule = 'no_spend'",
    ),
  ]);
  const habit = auto[0];
  if (!habit) return stored;
  const spend = await db.select<{ date: string }[]>(
    `SELECT DISTINCT t.date FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND t.refund = 0 AND t.recurring_id IS NULL AND t.date >= $1`,
    [habit.start_date],
  );
  const computed = noSpendLogs(
    spend.map((row) => row.date),
    habit.start_date,
    today,
  ).map((log) => ({ ...log, habit_id: habit.id }));
  return [...stored, ...computed];
}

export function listPauses(db: Db): Promise<StoredPause[]> {
  return db.select<StoredPause[]>(
    "SELECT habit_id, start_date, end_date FROM habit_pauses ORDER BY habit_id, start_date",
  );
}

/**
 * HAB-03: write, overwrite or (status null) delete the log of a day.
 */
export async function setLog(
  db: Db,
  habitId: number,
  date: string,
  status: LogStatus | null,
  value: number | null,
): Promise<"ok" | "auto"> {
  // HAB-10: never by hand. One user, so a read before the write is enough.
  const [habit] = await db.select<{ auto_rule: string | null }[]>(
    "SELECT auto_rule FROM habits WHERE id = $1",
    [habitId],
  );
  if (habit?.auto_rule) return "auto";
  if (status === null) {
    await db.execute(
      "DELETE FROM habit_logs WHERE habit_id = $1 AND date = $2",
      [habitId, date],
    );
    return "ok";
  }
  await db.execute(
    `INSERT INTO habit_logs (habit_id, date, status, value) VALUES ($1, $2, $3, $4)
     ON CONFLICT (habit_id, date) DO UPDATE SET status = excluded.status, value = excluded.value`,
    [habitId, date, status, value],
  );
  return "ok";
}

// CALC-06 for one habit ($1 = its id): it may come back when it is
// established, automatic (HAB-10) or fewer than 3 other active habits are building.
const MAY_RETURN = `((SELECT phase = 'established' OR auto_rule IS NOT NULL FROM habits WHERE id = $1)
  OR ${BUILDING_COUNT} < 3)`;

/** HAB-02. The type never changes (PRD v0.7, C6): old values would mean nothing. */
export async function updateHabit(
  db: Db,
  id: number,
  input: HabitInput,
): Promise<void> {
  await db.execute(
    `UPDATE habits SET name = $2, icon = $3, identity = $4, target_value = $5, unit = $6,
       frequency = $7, days_mask = $8, weekly_target = $9, anchor = $10, min_version = $11, min_value = $12, at_most = $13, per_week = $14, remind_at = $15
     WHERE id = $1`,
    [
      id,
      input.name,
      input.icon,
      input.identity,
      input.target_value,
      input.unit,
      input.frequency,
      input.days_mask,
      input.weekly_target,
      input.anchor,
      input.min_version,
      input.min_value,
      input.at_most ?? 0,
      input.per_week ?? 0,
      input.remind_at ?? null,
    ],
  );
}

/** HAB-02: a pause starts today (CALC-01: paused days are not scheduled). */
export async function pauseHabit(
  db: Db,
  id: number,
  today: string,
): Promise<void> {
  await db.execute(
    "INSERT INTO habit_pauses (habit_id, start_date) VALUES ($1, $2)",
    [id, today],
  );
}

/**
 * HAB-02 + CALC-06: the open pause ends yesterday; a pause started today is
 * removed. Refused when it would be a 4th active building habit.
 * Atomic per statement, as plugin-sql has no safe transactions (PRD Q6).
 */
export async function resumeHabit(
  db: Db,
  id: number,
  today: string,
): Promise<"ok" | "limit"> {
  const open = await db.select<unknown[]>(
    "SELECT 1 FROM habit_pauses WHERE habit_id = $1 AND end_date IS NULL",
    [id],
  );
  if (open.length === 0) return "ok"; // not paused (e.g. a stale double click)
  const yesterday = addDays(today, -1);
  const ended = await db.execute(
    `UPDATE habit_pauses SET end_date = $2
     WHERE habit_id = $1 AND end_date IS NULL AND start_date <= $2 AND ${MAY_RETURN}`,
    [id, yesterday],
  );
  const removed = await db.execute(
    `DELETE FROM habit_pauses
     WHERE habit_id = $1 AND end_date IS NULL AND start_date > $2 AND ${MAY_RETURN}`,
    [id, yesterday],
  );
  return ended.rowsAffected + removed.rowsAffected > 0 ? "ok" : "limit";
}

/**
 * HAB-02: archiving keeps all logs, and the archived days are a pause, so a
 * restored habit does not count them as missed (dev-team review F3).
 */
export async function archiveHabit(
  db: Db,
  id: number,
  today: string,
): Promise<void> {
  await db.execute("UPDATE habits SET archived_at = $2 WHERE id = $1", [
    id,
    today,
  ]);
  await db.execute(
    `INSERT INTO habit_pauses (habit_id, start_date)
     SELECT $1, $2 WHERE NOT EXISTS
       (SELECT 1 FROM habit_pauses WHERE habit_id = $1 AND end_date IS NULL)`,
    [id, today],
  );
}

/**
 * HAB-02 + CALC-06: restore and resume (the archive pause ends yesterday).
 * Refused when it would be a 4th active building habit.
 */
export async function restoreHabit(
  db: Db,
  id: number,
  today: string,
): Promise<"ok" | "limit"> {
  const result = await db.execute(
    `UPDATE habits SET archived_at = NULL WHERE id = $1 AND ${MAY_RETURN}`,
    [id],
  );
  if (result.rowsAffected === 0) return "limit";
  // ponytail: two statements; a single user can't race them, a pool could in theory
  return resumeHabit(db, id, today);
}

/**
 * CALC-05 + HAB-06: store "established" for habits that reached it (one-way,
 * only from building). Returns names that changed now, for a one-time notice.
 * Call before any limit check, so CALC-06 never reads a stale phase.
 */
export async function syncPhases(db: Db, today: string): Promise<string[]> {
  const [habits, logs, pauses] = await Promise.all([
    listHabits(db),
    listLogs(db, today),
    listPauses(db),
  ]);
  const changed: string[] = [];
  for (const habit of habits) {
    // HAB-10 never changes phase (plan F5: outside CALC-05).
    if (habit.phase !== "building" || habit.archived_at || habit.auto_rule)
      continue;
    const own = <T extends { habit_id: number }>(rows: T[]) =>
      rows.filter((row) => row.habit_id === habit.id);
    if (!reachesEstablished(habit, own(pauses), own(logs), today)) continue;
    const result = await db.execute(
      "UPDATE habits SET phase = 'established' WHERE id = $1 AND phase = 'building'",
      [habit.id],
    );
    if (result.rowsAffected > 0) changed.push(habit.name);
  }
  return changed;
}
