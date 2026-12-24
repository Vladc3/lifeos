import { accountBalance, openingFor, type AccountMoves } from "../lib/accounts";
import type { Db } from "./types";

export interface AccountInput {
  name: string;
  icon: string;
}

export interface Account extends AccountInput {
  id: number;
  archived_at: string | null;
  everyday: number; // 1 = the money for the day is counted from it (CALC-14)
  balance: number | null; // haléře, null = not filled in yet (CALC-13)
  moves: AccountMoves;
}

type Row = AccountInput &
  AccountMoves & {
    id: number;
    opening_balance: number | null;
    archived_at: string | null;
    everyday: number;
  };

/** FIN-13: all accounts with today's balance. What is dated later does not count yet. */
export async function listAccounts(db: Db, today: string): Promise<Account[]> {
  const byKind = (kind: "income" | "expense") =>
    // a refund is a negative expense
    `coalesce((SELECT sum(t.spent) FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.account_id = a.id AND c.kind = '${kind}' AND t.date <= $1), 0) AS ${kind}`;
  const rows = await db.select<Row[]>(
    `SELECT a.id, a.name, a.icon, a.opening_balance, a.archived_at, a.everyday,
       ${byKind("income")}, ${byKind("expense")},
       coalesce((SELECT sum(amount) FROM transfers
         WHERE to_account_id = a.id AND date <= $1), 0) AS received,
       coalesce((SELECT sum(amount) FROM transfers
         WHERE from_account_id = a.id AND date <= $1), 0) AS sent,
       coalesce((SELECT sum(amount) FROM investment_deposits
         WHERE account_id = a.id AND date <= $1), 0) AS invested
     FROM accounts a ORDER BY a.id`,
    [today],
  );
  return rows.map(
    ({
      opening_balance,
      income,
      expense,
      received,
      sent,
      invested,
      ...rest
    }) => {
      const moves = { income, expense, received, sent, invested };
      return {
        ...rest,
        moves,
        balance: accountBalance(opening_balance, moves),
      };
    },
  );
}

/** Case differences in ASCII only; the index in the DB is the last word. */
async function nameTaken(db: Db, name: string, exceptId: number) {
  const rows = await db.select<unknown[]>(
    "SELECT 1 FROM accounts WHERE archived_at IS NULL AND lower(name) = lower($1) AND id <> $2",
    [name, exceptId],
  );
  return rows.length > 0;
}

/** A new account has no movements, so its opening balance is today's one. */
export async function createAccount(
  db: Db,
  input: AccountInput,
  balance: number,
  everyday = true,
): Promise<"ok" | "name_taken"> {
  if (await nameTaken(db, input.name, 0)) return "name_taken";
  await db.execute(
    "INSERT INTO accounts (name, icon, opening_balance, everyday) VALUES ($1, $2, $3, $4)",
    [input.name, input.icon, balance, everyday ? 1 : 0],
  );
  return "ok";
}

export async function updateAccount(
  db: Db,
  id: number,
  input: AccountInput,
): Promise<"ok" | "name_taken"> {
  if (await nameTaken(db, input.name, id)) return "name_taken";
  await db.execute("UPDATE accounts SET name = $1, icon = $2 WHERE id = $3", [
    input.name,
    input.icon,
    id,
  ]);
  return "ok";
}

/** FIN-16: whether the money for the day is counted from this account. */
export async function setEveryday(
  db: Db,
  id: number,
  everyday: boolean,
): Promise<void> {
  await db.execute("UPDATE accounts SET everyday = $1 WHERE id = $2", [
    everyday ? 1 : 0,
    id,
  ]);
}

async function find(db: Db, id: number, today: string): Promise<Account> {
  const account = (await listAccounts(db, today)).find((a) => a.id === id);
  if (!account) throw new Error(`account ${id} does not exist`);
  return account;
}

/** FIN-13: the bank says something else. The opening balance moves, nothing more. */
export async function setAccountBalance(
  db: Db,
  id: number,
  balance: number,
  today: string,
): Promise<void> {
  const { moves } = await find(db, id, today);
  await db.execute("UPDATE accounts SET opening_balance = $1 WHERE id = $2", [
    openingFor(balance, moves),
    id,
  ]);
}

/** Money must not disappear from the total and payments must not go somewhere unseen. */
export async function archiveAccount(
  db: Db,
  id: number,
  today: string,
): Promise<"ok" | "not_empty" | "in_use" | "last"> {
  for (const day of [today, "9999-12-31"]) {
    const { balance, moves } = await find(db, id, day);
    if ((balance ?? accountBalance(0, moves)) !== 0) return "not_empty";
  }
  const payments = await db.select<unknown[]>(
    "SELECT 1 FROM recurring WHERE account_id = $1 AND archived_at IS NULL",
    [id],
  );
  if (payments.length > 0) return "in_use";
  const result = await db.execute(
    `UPDATE accounts SET archived_at = $1 WHERE id = $2 AND EXISTS (
       SELECT 1 FROM accounts WHERE archived_at IS NULL AND id <> $2)`,
    [today, id],
  );
  return result.rowsAffected > 0 ? "ok" : "last";
}

export async function restoreAccount(
  db: Db,
  id: number,
): Promise<"ok" | "name_taken"> {
  const [account] = await db.select<{ name: string }[]>(
    "SELECT name FROM accounts WHERE id = $1",
    [id],
  );
  if (await nameTaken(db, account.name, id)) return "name_taken";
  await db.execute("UPDATE accounts SET archived_at = NULL WHERE id = $1", [
    id,
  ]);
  return "ok";
}

/** FIN-01: the account of the last transaction typed by hand, else the first one. */
export async function lastUsedAccount(db: Db): Promise<number | null> {
  const [row] = await db.select<{ id: number | null }[]>(
    `SELECT coalesce(
       (SELECT t.account_id FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.recurring_id IS NULL AND a.archived_at IS NULL
        ORDER BY t.id DESC LIMIT 1),
       (SELECT min(id) FROM accounts WHERE archived_at IS NULL)) AS id`,
  );
  return row?.id ?? null;
}

export interface TransferInput {
  date: string; // YYYY-MM-DD
  amount: number; // haléře, > 0
  from_account_id: number;
  to_account_id: number;
  note: string | null;
}

export interface Transfer extends TransferInput {
  id: number;
}

/** FIN-14: transfers of a month (YYYY-MM), newest first. */
export function listTransfers(db: Db, month: string): Promise<Transfer[]> {
  return db.select<Transfer[]>(
    `SELECT id, date, amount, from_account_id, to_account_id, note FROM transfers
     WHERE substr(date, 1, 7) = $1 ORDER BY date DESC, id DESC`,
    [month],
  );
}

const values = (t: TransferInput) => [
  t.date,
  t.amount,
  t.from_account_id,
  t.to_account_id,
  t.note,
];

export async function createTransfer(
  db: Db,
  input: TransferInput,
): Promise<void> {
  await db.execute(
    "INSERT INTO transfers (date, amount, from_account_id, to_account_id, note) VALUES ($1, $2, $3, $4, $5)",
    values(input),
  );
}

export async function updateTransfer(
  db: Db,
  id: number,
  input: TransferInput,
): Promise<void> {
  await db.execute(
    "UPDATE transfers SET date = $1, amount = $2, from_account_id = $3, to_account_id = $4, note = $5 WHERE id = $6",
    [...values(input), id],
  );
}

export async function deleteTransfer(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM transfers WHERE id = $1", [id]);
}

export interface InvestmentMove {
  id: number;
  date: string;
  amount: number;
  account_id: number;
  name: string; // of the investment
}

/** Deposits paid from an account, so its list explains its balance (FIN-12). */
export function listInvestmentMoves(
  db: Db,
  month: string,
): Promise<InvestmentMove[]> {
  return db.select<InvestmentMove[]>(
    `SELECT d.id, d.date, d.amount, d.account_id, i.name
     FROM investment_deposits d JOIN investments i ON i.id = d.investment_id
     WHERE d.account_id IS NOT NULL AND substr(d.date, 1, 7) = $1
     ORDER BY d.date DESC, d.id DESC`,
    [month],
  );
}
