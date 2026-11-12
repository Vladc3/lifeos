-- Plan F5, F1 (PRD v0.9). Only SQL that SQLite 3.46 (bundled in sqlx) supports.
-- A CHECK lets NULL pass, so nullable columns are guarded with IS / coalesce.

-- DNE-01 (E4): position 1–3 and UNIQUE(date, position) = at most 3 tasks a day.
CREATE TABLE daily_tasks (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL CHECK (date(date) IS date),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 3),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (date, position)
);

-- HAB-10: the automatic "Den bez utrácení" habit, computed from transactions (CALC-10).
ALTER TABLE habits ADD COLUMN auto_rule TEXT CHECK (auto_rule IS NULL OR auto_rule = 'no_spend');

-- Only one automatic habit per rule (NULLs are distinct, so manual habits are free).
CREATE UNIQUE INDEX habits_auto_rule ON habits (auto_rule);
