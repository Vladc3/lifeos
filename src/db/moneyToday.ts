import { addDays, daysBetween, monthOf, shiftMonth } from "../lib/dates";
import { goalPlan } from "../lib/goals";
import {
  billsBefore,
  nextIncomeDate,
  untilPayday,
  type Bill,
  type Payment,
  type UntilPayday,
} from "../lib/untilPayday";
import { listAccounts } from "./accounts";
import { loadDailyLimit, type DailyLimitData } from "./dailyLimit";
import { listGoals } from "./goals";
import { listInvestments } from "./investments";
import { generateRecurring } from "./recurring";
import { getSetting, setSetting } from "./settings";
import type { Transaction } from "./transactions";
import type { Db } from "./types";

export interface MoneyToday {
  plan: UntilPayday;
  source: "money" | "budget"; // which of the two decided
  payday: string | null; // null = no regular income is set up
  until: string; // the first day that is not counted any more
  days: number;
  money: number; // on everyday accounts, before today's spending
  bills: Bill[];
  setAside: number;
  spentToday: number;
  paidToday: number; // regular payments of today, already in `money`
  hasBalances: boolean;
  unknown: number; // everyday accounts without a balance
  budget: DailyLimitData | null; // CALC-07, a voluntary ceiling
}

/** What is really there for the rest of today, to compare the two plans. */
const rest = (plan: UntilPayday) =>
  plan.state === "left"
    ? plan.left
    : plan.state === "over"
      ? -plan.over
      : -Infinity;

/**
 * CALC-14 from the DB: money on everyday accounts until the next pay. A monthly
 * budget (CALC-07) only lowers it. Null = no balance and no budget yet.
 */
export async function loadMoneyToday(
  db: Db,
  today: string,
): Promise<MoneyToday | null> {
  await generateRecurring(db, today); // today's payments are in the balances
  const budget = await loadDailyLimit(db, today);
  const month = monthOf(today);
  const everyday = (await listAccounts(db, today)).filter(
    (a) => a.everyday === 1 && a.archived_at === null,
  );
  const known = everyday.filter((a) => a.balance !== null);
  if (known.length === 0 && !budget) return null;
  const ids = JSON.stringify(known.map((a) => a.id));

  const payments = await db.select<Payment[]>(
    `SELECT r.id, r.name, r.amount, r.day_of_month, r.first_month, r.archived_at, c.kind
     FROM recurring r JOIN categories c ON c.id = r.category_id
     WHERE r.account_id IN (SELECT value FROM json_each($1))`,
    [ids],
  );
  const runs = await db.select<{ recurring_id: number; month: string }[]>(
    "SELECT recurring_id, month FROM recurring_runs WHERE month >= $1",
    [month],
  );
  // FIN-17: a pay that is late and was moved to a later day comes first.
  const [moved] = await db.select<{ date: string | null }[]>(
    `SELECT min(t.date) AS date
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'income' AND t.recurring_id IS NOT NULL AND t.date > $2
       AND t.account_id IN (SELECT value FROM json_each($1))`,
    [ids, today],
  );
  const payday =
    [nextIncomeDate(payments, today), moved.date]
      .filter((date) => date !== null)
      .sort()[0] ?? null;
  const until = payday ?? `${shiftMonth(month, 1)}-01`;
  const days = daysBetween(today, until);

  // FIN-19: a refund lowers today's spending in its category, not below zero.
  // What is left of it is already in the balance, like any money that came.
  const [spent] = await db.select<{ today: number; paid: number }[]>(
    `SELECT coalesce(sum(max(0, today)), 0) AS today, coalesce(sum(paid), 0) AS paid
     FROM (
       SELECT sum(CASE WHEN t.recurring_id IS NULL OR t.refund = 1 THEN t.spent ELSE 0 END) AS today,
         sum(CASE WHEN t.recurring_id IS NOT NULL AND t.refund = 0 THEN t.amount ELSE 0 END) AS paid
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE c.kind = 'expense' AND t.date = $2
         AND t.account_id IN (SELECT value FROM json_each($1))
       GROUP BY t.category_id)`,
    [ids, today],
  );
  const planned = await db.select<Bill[]>(
    `SELECT coalesce(t.note, c.name) AS name, t.amount, t.date
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND t.refund = 0 AND t.date > $2 AND t.date < $3
       AND t.account_id IN (SELECT value FROM json_each($1))`,
    [ids, today, until],
  );
  const bills = [...billsBefore(payments, runs, today, until), ...planned].sort(
    (a, b) => a.date.localeCompare(b.date),
  );

  const [kept] = await db.select<{ amount: number }[]>(
    `SELECT coalesce(sum(d.amount), 0) AS amount
     FROM goal_deposits d JOIN goals g ON g.id = d.goal_id
     WHERE g.archived_at IS NULL
       AND d.account_id IN (SELECT value FROM json_each($1))`,
    [ids],
  );
  // A pay that still comes this month brings the money for this month's goals.
  const waiting =
    monthOf(until) === month
      ? 0
      : [
          ...(await listGoals(db, month)).map(
            (g) => goalPlan(g, today) - g.deposited,
          ),
          ...(await listInvestments(db, month)).map(
            (i) => i.monthly_deposit - i.deposited,
          ),
        ].reduce((sum, left) => sum + Math.max(0, left), 0);

  const input = {
    money: known.reduce((sum, a) => sum + (a.balance ?? 0), spent.today),
    setAside: kept.amount + waiting,
    days,
    spentToday: spent.today,
  };
  const byMoney =
    known.length > 0
      ? untilPayday({
          ...input,
          bills: bills.reduce((sum, b) => sum + b.amount, 0),
        })
      : null;
  const byBudget =
    budget &&
    untilPayday({
      money: budget.budget - budget.spentBefore,
      bills: budget.reserved,
      setAside: 0,
      days: budget.daysLeft,
      spentToday: budget.spentToday,
    });
  const useBudget =
    byBudget !== null &&
    (byMoney === null ||
      (byMoney.state !== "short" && rest(byBudget) < rest(byMoney)));
  const plan = useBudget ? byBudget : byMoney;
  if (!plan) return null;
  return {
    ...input,
    plan,
    source: useBudget ? "budget" : "money",
    payday,
    until,
    bills,
    paidToday: spent.paid,
    hasBalances: known.length > 0,
    unknown: everyday.length - known.length,
    budget,
  };
}

/** UX-01: categories over their monthly limit, for a word on Dnes. */
export function categoriesOver(
  db: Db,
  today: string,
): Promise<{ name: string; over: number }[]> {
  return db.select(
    `SELECT c.name, sum(t.spent) - c.monthly_budget AS over
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE c.kind = 'expense' AND c.monthly_budget > 0 AND c.archived_at IS NULL
       AND substr(t.date, 1, 7) = $1
     GROUP BY c.id HAVING sum(t.spent) > c.monthly_budget ORDER BY over DESC`,
    [monthOf(today)],
  );
}

const PAY_CHECKED = "pay_checked"; // id of the last pay the user confirmed

/**
 * FIN-17: a regular income of the last 7 days booked by the plan and not
 * confirmed yet. Real pay can be late or different, and the day's money depends
 * on it. A corrected amount is an answer too, so it is not asked about again.
 */
export async function payToCheck(
  db: Db,
  today: string,
): Promise<Transaction | null> {
  const checked = Number((await getSetting(db, PAY_CHECKED)) ?? 0);
  const rows = await db.select<Transaction[]>(
    `SELECT t.id, t.date, t.amount, t.category_id, t.note, t.account_id, c.kind
     FROM transactions t JOIN categories c ON c.id = t.category_id
       JOIN recurring r ON r.id = t.recurring_id
     WHERE c.kind = 'income' AND t.amount = r.amount AND t.id > $1
       AND t.date BETWEEN $2 AND $3
     ORDER BY t.id LIMIT 1`,
    [checked, addDays(today, -6), today],
  );
  return rows[0] ?? null;
}

export const payChecked = (db: Db, id: number) =>
  setSetting(db, PAY_CHECKED, String(id));
