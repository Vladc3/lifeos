-- KAL-06: how many minutes before an event a notification comes, NULL = none.
ALTER TABLE events ADD COLUMN remind INTEGER
  CHECK (remind IS NULL OR remind IN (0, 10, 60, 1440));
-- HAB-13: a time of its own for the reminder of a habit, NULL = none.
ALTER TABLE habits ADD COLUMN remind_at TEXT
  CHECK (remind_at IS NULL OR strftime('%H:%M', remind_at) IS remind_at);
