import type { Db } from "./types";

export async function getSetting(db: Db, key: string): Promise<string | null> {
  const rows = await db.select<{ value: string }[]>(
    "SELECT value FROM settings WHERE key = $1",
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function setSetting(
  db: Db,
  key: string,
  value: string,
): Promise<void> {
  await db.execute(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}

export async function deleteSetting(db: Db, key: string): Promise<void> {
  await db.execute("DELETE FROM settings WHERE key = $1", [key]);
}

/** Writes the value; true only for the caller whose write changed it. */
export async function claim(
  db: Db,
  key: string,
  value: string,
): Promise<boolean> {
  const result = await db.execute(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value IS NOT excluded.value`,
    [key, value],
  );
  return result.rowsAffected === 1;
}

/** KAL-06: reminders up to this minute are sent. Never goes back in time. */
export async function claimReminders(db: Db, now: string): Promise<boolean> {
  const result = await db.execute(
    `INSERT INTO settings (key, value) VALUES ('reminded_until', $1)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value < excluded.value`,
    [now],
  );
  return result.rowsAffected === 1;
}

/**
 * HAB-07 (plan F5, F5): claim today's check-in before it is shown. Only the
 * write that changes the row wins, so two ticks or a failed write never send
 * it twice.
 */
export const claimCheckin = (
  db: Db,
  kind: "morning" | "evening" | "journal",
  today: string,
): Promise<boolean> => claim(db, `checkin_sent_${kind}`, today);
