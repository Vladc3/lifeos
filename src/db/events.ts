import {
  shiftSeries,
  type EventInput,
  type PlannedEvent,
} from "../lib/planner";
import type { Db } from "./types";

// KAL-04: the user's own events, only in this database.

/** Events that can be on a day of the range (occursOn decides which days). */
export function listEvents(
  db: Db,
  from: string,
  to: string,
): Promise<PlannedEvent[]> {
  return db.select<PlannedEvent[]>(
    `SELECT id, title, date, start_time AS "start", end_time AS "end", repeat, until, skips
     FROM events
     WHERE date <= $2 AND CASE WHEN repeat IS NULL THEN date >= $1
       ELSE until IS NULL OR until >= $1 END
     ORDER BY id`,
    [from, to],
  );
}

export async function createEvent(db: Db, e: EventInput): Promise<void> {
  await db.execute(
    `INSERT INTO events (title, date, start_time, end_time, repeat, until)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [e.title, e.date, e.start, e.end, e.repeat, e.until],
  );
}

/** Changes the event, all days of a repeating one. It was opened on `occurrence`. */
export async function updateEvent(
  db: Db,
  event: PlannedEvent,
  occurrence: string,
  input: EventInput,
): Promise<void> {
  const e = shiftSeries(event, occurrence, input);
  await db.execute(
    `UPDATE events SET title = $1, date = $2, start_time = $3, end_time = $4,
       repeat = $5, until = $6, skips = $7 WHERE id = $8`,
    [e.title, e.date, e.start, e.end, e.repeat, e.until, e.skips, event.id],
  );
}

/** Takes one day out of a repeating event. */
export async function skipDay(db: Db, id: number, date: string): Promise<void> {
  await db.execute(
    "UPDATE events SET skips = skips || $2 || ',' WHERE id = $1 AND instr(skips, $2) = 0",
    [id, date],
  );
}

/**
 * One day of a series becomes an event of its own. Added first: if the second
 * step fails, the day is there twice, never gone.
 */
export async function changeOneDay(
  db: Db,
  event: PlannedEvent,
  occurrence: string,
  input: EventInput,
): Promise<void> {
  await createEvent(db, { ...input, repeat: null, until: null });
  await skipDay(db, event.id, occurrence);
}

export async function deleteEvent(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM events WHERE id = $1", [id]);
}
