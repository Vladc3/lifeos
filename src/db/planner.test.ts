import { beforeEach, expect, it } from "vitest";
import { createGoal } from "./goals";
import { loadPlan } from "./planner";
import { createRecurring } from "./recurring";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

// KAL-03: what the calendar takes from money (FIN-05, FIN-06).
const TODAY = "2026-12-24";
let db: Db;
beforeEach(async () => {
  db = createTestDb();
  const [expense] = await db.select<{ id: number }[]>(
    "SELECT id FROM categories WHERE kind = 'expense' LIMIT 1",
  );
  await createRecurring(
    db,
    { name: "Gym", amount: 50000, category_id: expense.id, day_of_month: 24 },
    TODAY,
  );
  await createGoal(db, {
    type: "saving",
    name: "Holiday",
    icon: "✈️",
    target_amount: 100000,
    target_days: null,
    category_id: null,
    deadline: "2027-01-10",
  });
});

const plan = (hidden = false) =>
  loadPlan(db, "2026-11-30", "2027-01-31", TODAY, hidden);

it("a payment is there once: the entry today, then the ones to come", async () => {
  const { payments, goals } = await plan();
  expect(payments.map((p) => [p.date, p.name, p.amount])).toEqual([
    ["2026-12-24", "Gym", 50000],
    ["2027-01-24", "Gym", 50000],
  ]);
  expect(goals.map((g) => [g.name, g.deadline])).toEqual([
    ["Holiday", "2027-01-10"],
  ]);
});

it("FIN-16: without money tracking neither payments nor goals", async () => {
  expect(await plan(true)).toMatchObject({ payments: [], goals: [] });
});
