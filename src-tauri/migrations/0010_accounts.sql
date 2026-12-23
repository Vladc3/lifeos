-- FIN-13, FIN-14 (docs/plans/FIN-13-ucty.md).
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  icon TEXT NOT NULL,
  -- NULL = the user has not said yet how much is there, the balance is unknown.
  opening_balance INTEGER,
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX accounts_active_name ON accounts (name)
  WHERE archived_at IS NULL;

INSERT INTO accounts (id, name, icon) VALUES
  (1, 'Běžný', '💳'),
  (2, 'Hotovost', '💵'),
  (3, 'Spořicí', '🐷');

-- Moving own money: neither income nor expense, so not in transactions.
CREATE TABLE transfers (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL CHECK (date(date) IS date),
  amount INTEGER NOT NULL CHECK (amount > 0),
  from_account_id INTEGER NOT NULL REFERENCES accounts (id),
  to_account_id INTEGER NOT NULL REFERENCES accounts (id),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (from_account_id <> to_account_id)
);

-- SQLite cannot add a NOT NULL reference to a filled table, so the triggers
-- below make sure these two are never left without an account.
ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts (id);
ALTER TABLE recurring ADD COLUMN account_id INTEGER REFERENCES accounts (id);
-- NULL = the money did not come from an account of the app (all older deposits).
ALTER TABLE investment_deposits ADD COLUMN account_id INTEGER REFERENCES accounts (id);

UPDATE transactions SET account_id = 1;
UPDATE recurring SET account_id = 1;

CREATE TRIGGER transactions_default_account
AFTER INSERT ON transactions
WHEN NEW.account_id IS NULL
BEGIN
  UPDATE transactions SET account_id =
    (SELECT min(id) FROM accounts WHERE archived_at IS NULL)
  WHERE id = NEW.id;
END;

CREATE TRIGGER recurring_default_account
AFTER INSERT ON recurring
WHEN NEW.account_id IS NULL
BEGIN
  UPDATE recurring SET account_id =
    (SELECT min(id) FROM accounts WHERE archived_at IS NULL)
  WHERE id = NEW.id;
END;

CREATE INDEX transactions_account ON transactions (account_id);
