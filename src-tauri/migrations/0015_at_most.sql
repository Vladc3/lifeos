-- HAB-11: a habit to cut down on. The target is then the most that still counts as done.
ALTER TABLE habits ADD COLUMN at_most INTEGER NOT NULL DEFAULT 0 CHECK (at_most IN (0, 1));
