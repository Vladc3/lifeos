import { addDays } from "../lib/dates";
import type { Db } from "./types";

export interface DailyTask {
  id: number;
  date: string;
  title: string;
  done: number; // 0 / 1, as SQLite stores it
  position: number;
}

// Smallest free position (1–3) on day $1, NULL when the day is full (F2, E4).
const FREE_POSITION = `(SELECT p FROM (SELECT 1 AS p UNION ALL SELECT 2 UNION ALL SELECT 3)
  WHERE p NOT IN (SELECT position FROM daily_tasks WHERE date = $1) ORDER BY p LIMIT 1)`;

export function listTasks(db: Db, date: string): Promise<DailyTask[]> {
  return db.select<DailyTask[]>(
    "SELECT id, date, title, done, position FROM daily_tasks WHERE date = $1 ORDER BY position",
    [date],
  );
}

/** DNE-01: one statement takes the free position, so a 4th task inserts nothing. */
export async function addTask(
  db: Db,
  date: string,
  title: string,
): Promise<"ok" | "full"> {
  const result = await db.execute(
    `INSERT INTO daily_tasks (date, title, position)
     SELECT $1, $2, ${FREE_POSITION} WHERE ${FREE_POSITION} IS NOT NULL`,
    [date, title],
  );
  return result.rowsAffected === 1 ? "ok" : "full";
}

export async function setTaskDone(
  db: Db,
  id: number,
  done: boolean,
): Promise<void> {
  await db.execute("UPDATE daily_tasks SET done = $2 WHERE id = $1", [
    id,
    done ? 1 : 0, // plugin-sql would send a boolean as text
  ]);
}

export async function deleteTask(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM daily_tasks WHERE id = $1", [id]);
}

const KEEP_DAYS = 14; // UX-01: how long an unfinished task is offered again

/** DNE-01: undone tasks of the last two weeks, offered for moving to today. */
export function listUndone(db: Db, today: string): Promise<DailyTask[]> {
  return db.select<DailyTask[]>(
    `SELECT id, date, title, done, position FROM daily_tasks
     WHERE date >= $1 AND date < $2 AND done = 0 ORDER BY date, position`,
    [addDays(today, -KEEP_DAYS), today],
  );
}

/**
 * DNE-01 (F12): moves the undone tasks in their order, as many as fit.
 * One UPDATE per task, each takes a free position or nothing. Returns how many moved.
 */
export async function carryOver(db: Db, today: string): Promise<number> {
  let moved = 0;
  for (const { id } of await listUndone(db, today)) {
    const result = await db.execute(
      `UPDATE daily_tasks SET date = $1, position = ${FREE_POSITION}
       WHERE id = $2 AND ${FREE_POSITION} IS NOT NULL`,
      [today, id],
    );
    moved += result.rowsAffected;
  }
  return moved;
}
