import { beforeEach, describe, expect, it } from "vitest";
import { listAccounts } from "./accounts";
import { archiveCategory } from "./categories";
import { listGoals } from "./goals";
import { listHabits } from "./habits";
import { listInvestments } from "./investments";
import {
  deleteAccount,
  deleteGoal,
  deleteHabit,
  deleteInvestment,
  deleteRecurring,
  listArchivedGoals,
  listArchivedInvestments,
  restoreGoal,
  restoreInvestment,
} from "./remove";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const count = async (table: string, where = "1=1") => {
  const [row] = await db.select<{ n: number }[]>(
    `SELECT count(*) AS n FROM ${table} WHERE ${where}`,
  );
  return row.n;
};
const habit = (id: number) =>
  db.execute(
    "INSERT INTO habits (id, name, icon, type, frequency, start_date) VALUES ($1, 'H' || CAST($1 AS INTEGER), '✅', 'check', 'daily', '2026-11-01')",
    [id],
  );
const goal = (id: number, archived: string | null = null) =>
  db.execute(
    "INSERT INTO goals (id, type, name, icon, target_amount, priority, deadline, archived_at) VALUES ($1, 'saving', 'G' || CAST($1 AS INTEGER), '🎯', 1000, $1, '2027-01-01', $2)",
    [id, archived],
  );
const investment = (id: number, archived: string | null = null) =>
  db.execute(
    "INSERT INTO investments (id, name, icon, base_value, monthly_deposit, archived_at) VALUES ($1, 'I' || CAST($1 AS INTEGER), '📈', 0, 0, $2)",
    [id, archived],
  );
const payment = (id: number) =>
  db.execute(
    "INSERT INTO recurring (id, name, amount, category_id, day_of_month, first_month, account_id) VALUES ($1, 'P', 100, 1, 5, '2026-11', 1)",
    [id],
  );

describe("SYS-05 deleting for good", () => {
  it("a habit goes with its days and pauses, the others stay", async () => {
    for (const id of [1, 2]) {
      await habit(id);
      await db.execute(
        "INSERT INTO habit_logs (habit_id, date, status) VALUES ($1, '2026-11-02', 'done')",
        [id],
      );
      await db.execute(
        "INSERT INTO habit_pauses (habit_id, start_date) VALUES ($1, '2026-11-03')",
        [id],
      );
    }
    await deleteHabit(db, 1);
    expect((await listHabits(db)).map((h) => h.id)).toEqual([2]);
    expect(await count("habit_logs")).toBe(1);
    expect(await count("habit_pauses")).toBe(1);
  });

  it("a goal goes with its deposits", async () => {
    for (const id of [1, 2]) {
      await goal(id);
      await db.execute(
        "INSERT INTO goal_deposits (goal_id, date, amount) VALUES ($1, '2026-11-02', 100)",
        [id],
      );
    }
    await deleteGoal(db, 1);
    expect((await listGoals(db, "2026-11")).map((g) => g.id)).toEqual([2]);
    expect(await count("goal_deposits")).toBe(1);
  });

  it("an investment goes with its deposits, the money is back on the account", async () => {
    await db.execute("UPDATE accounts SET opening_balance = 1000 WHERE id = 1");
    await investment(1);
    await db.execute(
      "INSERT INTO investment_deposits (investment_id, date, amount, account_id) VALUES (1, '2026-11-02', 300, 1)",
    );
    const balance = async () =>
      (await listAccounts(db, "2026-11-30")).find((a) => a.id === 1)?.balance;
    expect(await balance()).toBe(700);
    await deleteInvestment(db, 1);
    expect(await listInvestments(db, "2026-11")).toEqual([]);
    expect(await balance()).toBe(1000);
  });

  it("a payment only while no transaction came from it (CALC-10)", async () => {
    await payment(1);
    await db.execute(
      "INSERT INTO transactions (date, amount, category_id, recurring_id, account_id) VALUES ('2026-11-05', 100, 1, 1, 1)",
    );
    expect(await deleteRecurring(db, 1)).toBe("in_use");
    expect(await count("recurring")).toBe(1);
    expect(await count("transactions", "recurring_id = 1")).toBe(1);
    await db.execute("DELETE FROM transactions");
    expect(await deleteRecurring(db, 1)).toBe("ok");
    expect(await count("recurring")).toBe(0);
    expect(await count("recurring_runs")).toBe(0);
  });

  it("an account only when nothing uses it and it is not the last one", async () => {
    expect(await deleteAccount(db, 3)).toBe("ok");
    await payment(1);
    expect(await deleteAccount(db, 1)).toBe("in_use");
    await db.execute(
      "INSERT INTO transfers (date, amount, from_account_id, to_account_id) VALUES ('2026-11-02', 5, 1, 2)",
    );
    expect(await deleteAccount(db, 2)).toBe("in_use");
    await db.execute("DELETE FROM transfers");
    await db.execute("DELETE FROM recurring_runs");
    await db.execute("DELETE FROM recurring");
    expect(await deleteAccount(db, 2)).toBe("ok");
    expect(await deleteAccount(db, 1)).toBe("last");
    expect(await count("accounts")).toBe(1);
  });
});

describe("archived goals and investments (FIN-06, FIN-12)", () => {
  it("are listed apart and can come back", async () => {
    await goal(1);
    await goal(2, "2026-11-02");
    await investment(1, "2026-11-02");
    expect((await listArchivedGoals(db)).map((g) => g.name)).toEqual(["G2"]);
    expect((await listArchivedInvestments(db)).map((i) => i.name)).toEqual([
      "I1",
    ]);
    expect(await restoreGoal(db, 2)).toBe("ok");
    await restoreInvestment(db, 1);
    expect(await listArchivedGoals(db)).toEqual([]);
    expect(await listInvestments(db, "2026-11")).toHaveLength(1);
  });

  it("a limit goal does not come back to an archived category (G9)", async () => {
    await db.execute(
      "INSERT INTO goals (id, type, name, icon, target_amount, category_id, priority, archived_at) VALUES (1, 'limit', 'L', '🎯', 1000, 1, 1, '2026-11-02')",
    );
    expect(await archiveCategory(db, 1, "2026-11-03")).toBe("ok");
    expect(await restoreGoal(db, 1)).toBe("category");
    expect(await listArchivedGoals(db)).toHaveLength(1);
  });
});
