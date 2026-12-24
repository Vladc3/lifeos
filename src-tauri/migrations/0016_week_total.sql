-- HAB-12: the target is a total for the whole week (25 km), however it is split over the days.
ALTER TABLE habits ADD COLUMN per_week INTEGER NOT NULL DEFAULT 0 CHECK (per_week IN (0, 1));
