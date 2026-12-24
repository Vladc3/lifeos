-- KAL-04: the user's own events. A repeating one is a single row, its days are
-- computed (src/lib/planner.ts). start_time NULL = all day.
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  date TEXT NOT NULL CHECK (date(date) IS date),
  start_time TEXT CHECK (start_time IS NULL OR strftime('%H:%M', start_time) IS start_time),
  end_time TEXT CHECK (end_time IS NULL OR strftime('%H:%M', end_time) IS end_time),
  repeat TEXT CHECK (repeat IS NULL OR repeat IN ('daily', 'weekly', 'monthly')),
  until TEXT CHECK (until IS NULL OR date(until) IS until), -- the last day it can be on
  -- Days taken out of the series, each followed by a comma. In the row, so a move
  -- of the whole series is one statement.
  skips TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_time IS NULL OR (start_time IS NOT NULL AND end_time > start_time)),
  CHECK (until IS NULL OR (repeat IS NOT NULL AND until >= date))
);
