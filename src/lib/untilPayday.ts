import type { CategoryKind } from "../db/categories";
import { monthOf, shiftMonth } from "./dates";
import { paymentDate, type RecurringSchedule } from "./recurring";

export interface Payment extends RecurringSchedule {
  id: number;
  name: string;
  amount: number; // haléře
  kind: CategoryKind;
}

export interface Bill {
  name: string;
  amount: number;
  date: string; // YYYY-MM-DD
}

/** The first date of a payment after today. */
function nextDate(payment: RecurringSchedule, today: string): string {
  const start = [payment.first_month, monthOf(today)].sort()[1];
  const date = paymentDate(start, payment.day_of_month);
  return date > today
    ? date
    : paymentDate(shiftMonth(start, 1), payment.day_of_month);
}

/** CALC-14 N: the next regular income. Null = none is set up. */
export function nextIncomeDate(
  payments: Payment[],
  today: string,
): string | null {
  const dates = payments
    .filter((p) => p.kind === "income" && !p.archived_at)
    .map((p) => nextDate(p, today));
  return dates.sort()[0] ?? null;
}

/** CALC-14 U: regular expenses after today and before `until`, by date. */
export function billsBefore(
  payments: Payment[],
  runs: { recurring_id: number; month: string }[],
  today: string,
  until: string,
): Bill[] {
  const bills: Bill[] = [];
  for (const p of payments) {
    if (p.kind !== "expense" || p.archived_at) continue;
    for (
      let date = nextDate(p, today);
      date < until;
      date = paymentDate(shiftMonth(monthOf(date), 1), p.day_of_month)
    ) {
      const month = monthOf(date);
      if (!runs.some((r) => r.recurring_id === p.id && r.month === month))
        bills.push({ name: p.name, amount: p.amount, date });
    }
  }
  return bills.sort((a, b) => a.date.localeCompare(b.date));
}

export interface UntilPaydayInput {
  money: number; // M: on everyday accounts, before today's spending
  bills: number; // U
  setAside: number; // G
  days: number; // D, today included, at least 1
  spentToday: number; // without regular payments
}

export type UntilPayday =
  | { state: "left"; perDay: number; left: number }
  | { state: "over"; perDay: number; over: number; tomorrow: number }
  | { state: "short"; missing: number };

/** CALC-14: what is there for today. Never a negative amount "to spend". */
export function untilPayday(input: UntilPaydayInput): UntilPayday {
  const { days, spentToday } = input;
  const free = input.money - input.bills - input.setAside;
  const rest = free - spentToday;
  if (rest < 0) return { state: "short", missing: -rest };
  const perDay = Math.floor(free / days);
  if (spentToday <= perDay)
    return { state: "left", perDay, left: perDay - spentToday };
  // Over today with money left means at least one more day (days = 1 is "short").
  return {
    state: "over",
    perDay,
    over: spentToday - perDay,
    tomorrow: Math.floor(rest / (days - 1)),
  };
}
