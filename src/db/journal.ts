import type { Db } from "./types";

export interface JournalText {
  text: string;
  mood: number | null; // 1–5
  energy: number | null; // 1–5
}

export interface JournalEntry extends JournalText {
  date: string; // YYYY-MM-DD
}

/** DEN-02: newest day first. */
export function listEntries(db: Db): Promise<JournalEntry[]> {
  return db.select<JournalEntry[]>(
    "SELECT date, text, mood, energy FROM journal_entries ORDER BY date DESC",
  );
}

export async function getEntry(
  db: Db,
  date: string,
): Promise<JournalEntry | null> {
  const [row] = await db.select<JournalEntry[]>(
    "SELECT date, text, mood, energy FROM journal_entries WHERE date = $1",
    [date],
  );
  return row ?? null;
}

/** DEN-01: one per day. An emptied entry is deleted. */
export async function saveEntry(
  db: Db,
  date: string,
  { text, mood, energy }: JournalText,
): Promise<void> {
  const trimmed = text.trim();
  if (trimmed === "" && mood === null && energy === null) {
    await db.execute("DELETE FROM journal_entries WHERE date = $1", [date]);
    return;
  }
  await db.execute(
    `INSERT INTO journal_entries (date, text, mood, energy) VALUES ($1, $2, $3, $4)
     ON CONFLICT (date) DO UPDATE SET text = excluded.text,
       mood = excluded.mood, energy = excluded.energy`,
    [date, trimmed, mood, energy],
  );
}

/** NAS-02: the reminder of its own needs no reason but an empty day. */
export async function hasEntry(db: Db, date: string): Promise<boolean> {
  const rows = await db.select<unknown[]>(
    "SELECT 1 FROM journal_entries WHERE date = $1",
    [date],
  );
  return rows.length > 0;
}

/** CALC-12: today is not written yet. Never true for who does not keep a diary. */
export async function journalDue(db: Db, today: string): Promise<boolean> {
  const [row] = await db.select<{ due: number }[]>(
    `SELECT EXISTS (SELECT 1 FROM journal_entries)
       AND NOT EXISTS (SELECT 1 FROM journal_entries WHERE date = $1) AS due`,
    [today],
  );
  return Boolean(row?.due);
}
