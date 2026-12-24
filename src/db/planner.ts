import {
  plannedPayments,
  type DayGoal,
  type PlanData,
  type PlannedPayment,
} from "../lib/planner";
import type { CategoryKind } from "./categories";
import { listTasksBetween } from "./dailyTasks";
import { listEvents } from "./events";
import { generateRecurring, type Recurring } from "./recurring";
import type { Db } from "./types";

/** KAL-03: everything of the app itself between two days, both included. */
export async function loadPlan(
  db: Db,
  from: string,
  to: string,
  today: string,
  moneyHidden: boolean, // FIN-16
): Promise<Omit<PlanData, "external">> {
  const [tasks, events] = await Promise.all([
    listTasksBetween(db, from, to),
    listEvents(db, from, to),
  ]);
  if (moneyHidden) return { tasks, events, payments: [], goals: [] };

  await generateRecurring(db, today); // what is due by today is an entry
  const [paid, recurring, runs, goals] = await Promise.all([
    db.select<PlannedPayment[]>(
      `SELECT 't' || t.id AS key, t.date, r.name, t.amount, c.kind
       FROM transactions t JOIN recurring r ON r.id = t.recurring_id
         JOIN categories c ON c.id = t.category_id
       WHERE t.date BETWEEN $1 AND $2 ORDER BY t.date, t.id`,
      [from, to],
    ),
    db.select<(Recurring & { kind: CategoryKind })[]>(
      `SELECT r.id, r.name, r.amount, r.day_of_month, r.first_month, r.archived_at, c.kind
       FROM recurring r JOIN categories c ON c.id = r.category_id
       WHERE r.archived_at IS NULL ORDER BY r.id`,
    ),
    db.select<{ recurring_id: number; month: string }[]>(
      "SELECT recurring_id, month FROM recurring_runs",
    ),
    db.select<DayGoal[]>(
      `SELECT id, name, deadline FROM goals
       WHERE archived_at IS NULL AND deadline BETWEEN $1 AND $2 ORDER BY priority, id`,
      [from, to],
    ),
  ]);
  return {
    tasks,
    events,
    payments: [...paid, ...plannedPayments(recurring, runs, from, to, today)],
    goals,
  };
}
