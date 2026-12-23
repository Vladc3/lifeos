import type { TransferInput } from "../db/accounts";
import { isValidDate } from "./dates";
import { parseAmount, parseOptionalAmount } from "./money";

/** Everything that moved an account up to today, in haléře. */
export interface AccountMoves {
  income: number;
  expense: number;
  received: number; // transfers in
  sent: number; // transfers out
  invested: number; // deposits to investments
}

const net = (m: AccountMoves) =>
  m.income - m.expense + m.received - m.sent - m.invested;

/** CALC-13. Unknown (null) until the user says how much is on the account. */
export function accountBalance(
  opening: number | null,
  moves: AccountMoves,
): number | null {
  return opening === null ? null : opening + net(moves);
}

/** CALC-13: the opening balance that makes today's balance the given one. */
export function openingFor(balance: number, moves: AccountMoves): number {
  return balance - net(moves);
}

/** FIN-15: accounts and investments together. Unknown balances are only counted. */
export function moneyTotals(
  accounts: { balance: number | null; archived_at: string | null }[],
  investments: { value: number }[],
) {
  const active = accounts.filter((a) => a.archived_at === null);
  const onAccounts = active.reduce((sum, a) => sum + (a.balance ?? 0), 0);
  const invested = investments.reduce((sum, i) => sum + i.value, 0);
  return {
    accounts: onAccounts,
    investments: invested,
    total: onAccounts + invested,
    unknown: active.filter((a) => a.balance === null).length,
  };
}

/** A balance as typed: unlike an amount it can be zero or below, but not empty. */
export function parseBalance(input: string): number | null {
  const [, sign, digits] = /^([-−]?)(.*)$/.exec(input.replace(/\s/g, "")) ?? [];
  if (!digits) return null;
  const value = parseOptionalAmount(digits);
  return value && sign ? -value : value;
}

/** Active accounts; an edited record keeps its archived one, like categories do. */
export function accountOptions<
  T extends { id: number; archived_at: string | null },
>(accounts: T[], ...current: (number | null)[]): T[] {
  return accounts.filter(
    (a) => a.archived_at === null || current.includes(a.id),
  );
}

export interface TransferFormValues {
  amount: string; // as typed
  fromId: string; // <select> values
  toId: string;
  date: string;
  note: string;
}

export type TransferFormResult =
  | { ok: true; value: TransferInput }
  | { ok: false; error: "amount" | "account" | "same" | "date" };

/** FIN-14 validation at the UI → DB boundary (NFR-07). */
export function validateTransferForm(
  values: TransferFormValues,
  accounts: { id: number; archived_at: string | null }[],
  current: number[] = [],
): TransferFormResult {
  const amount = parseAmount(values.amount);
  if (amount === null) return { ok: false, error: "amount" };
  const from = Number(values.fromId);
  const to = Number(values.toId);
  const allowed = accountOptions(accounts, ...current).map((a) => a.id);
  if (!allowed.includes(from) || !allowed.includes(to))
    return { ok: false, error: "account" };
  if (from === to) return { ok: false, error: "same" };
  if (!isValidDate(values.date)) return { ok: false, error: "date" };
  return {
    ok: true,
    value: {
      amount,
      from_account_id: from,
      to_account_id: to,
      date: values.date,
      note: values.note.trim() || null,
    },
  };
}
