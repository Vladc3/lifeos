-- DEN-01: one entry per day. Text, mood and energy are each optional, but an
-- entry with none of them is not kept (src/db/journal.ts deletes it).
CREATE TABLE journal_entries (
  date TEXT PRIMARY KEY NOT NULL CHECK (date(date) IS date),
  text TEXT NOT NULL DEFAULT '',
  mood INTEGER CHECK (mood IS NULL OR mood BETWEEN 1 AND 5),
  energy INTEGER CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
