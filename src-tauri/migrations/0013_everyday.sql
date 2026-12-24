-- FIN-16, CALC-14 (docs/plans/UX-01-penize-do-vyplaty.md).
-- Which accounts the money for the day is counted from. Savings are not among them.
ALTER TABLE accounts ADD COLUMN everyday INTEGER NOT NULL DEFAULT 1
  CHECK (everyday IN (0, 1));
UPDATE accounts SET everyday = 0 WHERE icon = '🐷';

-- Where the money put aside lies. NULL = not said (all older deposits).
ALTER TABLE goal_deposits ADD COLUMN account_id INTEGER REFERENCES accounts (id);
