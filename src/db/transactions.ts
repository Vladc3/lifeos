import type { CategoryKind } from "./categories";
import type { Db } from "./types";

export interface TransactionInput {
  date: string; // YYYY-MM-DD
  amount: number; // haléře, > 0
  category_id: number;
  note: string | null;
}

export interface Transaction extends TransactionInput {
  id: number;
  kind: CategoryKind; // not stored: the kind of its category (PRD v0.6 kap. 7)
}

const noteOrNull = (note: string | null) => note?.trim() || null;

export async function createTransaction(
  db: Db,
  input: TransactionInput,
): Promise<void> {
  await db.execute(
    "INSERT INTO transactions (date, amount, category_id, note) VALUES ($1, $2, $3, $4)",
    [input.date, input.amount, input.category_id, noteOrNull(input.note)],
  );
}

export async function updateTransaction(
  db: Db,
  id: number,
  input: TransactionInput,
): Promise<void> {
  await db.execute(
    "UPDATE transactions SET date = $1, amount = $2, category_id = $3, note = $4 WHERE id = $5",
    [input.date, input.amount, input.category_id, noteOrNull(input.note), id],
  );
}

export async function deleteTransaction(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM transactions WHERE id = $1", [id]);
}

/** FIN-02: one month (YYYY-MM), newest first, optionally one category. */
export function listTransactions(
  db: Db,
  month: string,
  categoryId: number | null = null,
): Promise<Transaction[]> {
  return db.select<Transaction[]>(
    `SELECT t.id, t.date, t.amount, t.category_id, t.note, c.kind
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE substr(t.date, 1, 7) = $1 AND ($2 IS NULL OR t.category_id = $2)
     ORDER BY t.date DESC, t.id DESC`,
    [month, categoryId],
  );
}

export interface ExpenseTotals {
  total: number;
  byCategory: Record<number, number>;
}

/** Expenses from day to day (both included) per category and in total, in haléře. */
export async function expensesBetween(
  db: Db,
  from: string,
  to: string,
): Promise<ExpenseTotals> {
  const rows = await db.select<{ category_id: number; spent: number }[]>(
    `SELECT t.category_id, sum(t.amount) AS spent
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND t.date BETWEEN $1 AND $2
     GROUP BY t.category_id`,
    [from, to],
  );
  return {
    total: rows.reduce((sum, row) => sum + row.spent, 0),
    byCategory: Object.fromEntries(rows.map((r) => [r.category_id, r.spent])),
  };
}

/** FIN-04: expenses of a month (YYYY-MM). */
export function monthExpenses(db: Db, month: string): Promise<ExpenseTotals> {
  return expensesBetween(db, `${month}-01`, `${month}-31`); // text order, any month length
}

/** CALC-12 evening: all expenses of one day in haléře, recurring included. */
export async function spentOn(db: Db, date: string): Promise<number> {
  const [row] = await db.select<{ total: number }[]>(
    `SELECT coalesce(sum(t.amount), 0) AS total
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND t.date = $1`,
    [date],
  );
  return row?.total ?? 0;
}

/** Expenses per day (both ends included) in haléře; days without any are missing. */
export async function spentByDay(
  db: Db,
  from: string,
  to: string,
): Promise<Record<string, number>> {
  const rows = await db.select<{ date: string; spent: number }[]>(
    `SELECT t.date, sum(t.amount) AS spent
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND t.date BETWEEN $1 AND $2
     GROUP BY t.date`,
    [from, to],
  );
  return Object.fromEntries(rows.map((r) => [r.date, r.spent]));
}
