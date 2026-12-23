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

/** DNE-01: undone tasks from yesterday, offered for moving to today. */
export async function undoneCount(db: Db, today: string): Promise<number> {
  const [row] = await db.select<{ n: number }[]>(
    "SELECT count(*) AS n FROM daily_tasks WHERE date = $1 AND done = 0",
    [addDays(today, -1)],
  );
  return row.n;
}

/**
 * DNE-01 (F12): moves yesterday's undone tasks in their order, as many as fit.
 * One UPDATE per task, each takes a free position or nothing. Returns how many moved.
 */
export async function carryOver(db: Db, today: string): Promise<number> {
  const undone = await db.select<{ id: number }[]>(
    "SELECT id FROM daily_tasks WHERE date = $1 AND done = 0 ORDER BY position",
    [addDays(today, -1)],
  );
  let moved = 0;
  for (const { id } of undone) {
    const result = await db.execute(
      `UPDATE daily_tasks SET date = $1, position = ${FREE_POSITION}
       WHERE id = $2 AND ${FREE_POSITION} IS NOT NULL`,
      [today, id],
    );
    moved += result.rowsAffected;
  }
  return moved;
}
