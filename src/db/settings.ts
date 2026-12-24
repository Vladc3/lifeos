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

/**
 * HAB-07 (plan F5, F5): claim today's check-in before it is shown. Only the
 * write that changes the row wins, so two ticks or a failed write never send
 * it twice.
 */
export async function claimCheckin(
  db: Db,
  kind: "morning" | "evening" | "journal",
  today: string,
): Promise<boolean> {
  const result = await db.execute(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value IS NOT excluded.value`,
    [`checkin_sent_${kind}`, today],
  );
  return result.rowsAffected === 1;
}
