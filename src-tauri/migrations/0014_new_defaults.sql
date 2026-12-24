-- UX-01: rent and a doctor had no category. Only for a new database: in a used one
-- the list belongs to the user.
INSERT INTO categories (name, icon, color, kind)
SELECT column1, column2, column3, 'expense' FROM (VALUES
  ('Bydlení', '🏠', '#f59e0b'),
  ('Zdraví', '💊', '#ef4444'))
WHERE NOT EXISTS (SELECT 1 FROM settings)
  AND NOT EXISTS (SELECT 1 FROM transactions)
  AND NOT EXISTS (SELECT 1 FROM habits);
