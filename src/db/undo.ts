import type { PlannedEvent } from "../lib/planner";
import { FREE_POSITION, updateTask, type DailyTask } from "./dailyTasks";
import { deleteEvent } from "./events";
import type { Db } from "./types";

// SYS-07: a change of the calendar that can be taken back. What the row was is
// remembered before the change, so every kind of change has the same way back.

/** Runs the change. The result puts the event back and removes what it split off. */
export async function undoableEvent(
  db: Db,
  event: PlannedEvent,
  change: () => Promise<unknown>,
): Promise<() => Promise<void>> {
  const [top] = await db.select<{ id: number | null }[]>(
    "SELECT max(id) AS id FROM events",
  );
  await change();
  const created = await db.select<{ id: number }[]>(
    "SELECT id FROM events WHERE id > $1",
    [top?.id ?? 0],
  );
  return async () => {
    // Back first: if the second step fails, a day is there twice, never gone.
    await db.execute(
      `INSERT INTO events (id, title, date, start_time, end_time, repeat, until, skips, remind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, date = excluded.date,
         start_time = excluded.start_time, end_time = excluded.end_time,
         repeat = excluded.repeat, until = excluded.until, skips = excluded.skips,
         remind = excluded.remind`,
      [
        event.id,
        event.title,
        event.date,
        event.start,
        event.end,
        event.repeat,
        event.until,
        event.skips,
        event.remind,
      ],
    );
    for (const { id } of created) await deleteEvent(db, id);
  };
}

/** The same for a task. Its day may be full by the time it is taken back. */
export async function undoableTask(
  db: Db,
  task: DailyTask,
  change: () => Promise<unknown>,
): Promise<() => Promise<"ok" | "full">> {
  await change();
  // Asked now, not on the way back: a new task can get the id of a deleted one.
  const [still] = await db.select<unknown[]>(
    "SELECT 1 FROM daily_tasks WHERE id = $1",
    [task.id],
  );
  return () => (still ? updateTask(db, task.id, task) : restoreTask(db, task));
}

async function restoreTask(db: Db, task: DailyTask): Promise<"ok" | "full"> {
  const result = await db.execute(
    `INSERT INTO daily_tasks (date, title, done, position)
     SELECT $1, $2, $3, ${FREE_POSITION} WHERE ${FREE_POSITION} IS NOT NULL`,
    [task.date, task.title, task.done],
  );
  return result.rowsAffected === 1 ? "ok" : "full";
}
