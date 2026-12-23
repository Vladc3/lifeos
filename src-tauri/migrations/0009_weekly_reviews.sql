-- REV-01 (plan F6): one review per week, identified by its Monday.
-- The first CHECK also rejects anything that is not a real date.
CREATE TABLE weekly_reviews (
  id INTEGER PRIMARY KEY,
  week_start TEXT NOT NULL UNIQUE
    CHECK (date(week_start) IS week_start)
    CHECK (strftime('%w', week_start) IS '1'),
  went_well TEXT NOT NULL DEFAULT '',
  went_badly TEXT NOT NULL DEFAULT '',
  change_next TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
