-- KAL-04: an event may end on the next day (a night shift, 22:00 to 06:00) and
-- repeat every year. SQLite cannot change a CHECK, so the table is copied.
CREATE TABLE events_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  date TEXT NOT NULL CHECK (date(date) IS date),
  start_time TEXT CHECK (start_time IS NULL OR strftime('%H:%M', start_time) IS start_time),
  end_time TEXT CHECK (end_time IS NULL OR strftime('%H:%M', end_time) IS end_time),
  repeat TEXT CHECK (repeat IS NULL OR repeat IN ('daily', 'weekly', 'monthly', 'yearly')),
  until TEXT CHECK (until IS NULL OR date(until) IS until),
  skips TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_time IS NULL OR (start_time IS NOT NULL AND end_time <> start_time)),
  CHECK (until IS NULL OR (repeat IS NOT NULL AND until >= date))
);
INSERT INTO events_new SELECT id, title, date, start_time, end_time, repeat, until, skips, created_at FROM events;
DROP TABLE events;
ALTER TABLE events_new RENAME TO events;
