-- FIN-19: money back for something bought. It belongs to the expense category it was
-- spent from and lowers it. The amount stays positive like everywhere else.
ALTER TABLE transactions ADD COLUMN refund INTEGER NOT NULL DEFAULT 0 CHECK (refund IN (0, 1));

-- What the entry adds to the expenses, so no query has to think about the sign.
ALTER TABLE transactions ADD COLUMN spent INTEGER
  GENERATED ALWAYS AS (CASE refund WHEN 1 THEN -amount ELSE amount END) VIRTUAL;
