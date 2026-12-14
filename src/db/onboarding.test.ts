import { beforeEach, describe, expect, it } from "vitest";
import { shouldOnboard } from "./onboarding";
import { getSetting, setSetting } from "./settings";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

// ONB-01 (plan F5, R2, F11, P17): the wizard only for a really empty DB.
let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const firstExpense = async () =>
  (
    await db.select<{ id: number }[]>(
      "SELECT id FROM categories WHERE kind = 'expense' ORDER BY id LIMIT 1",
    )
  )[0]?.id;

describe("shouldOnboard (ONB-01, P17)", () => {
  it("an empty DB with default categories gets the wizard, no key is set", async () => {
    expect(await shouldOnboard(db)).toBe(true);
    expect(await getSetting(db, "onboarding_done")).toBeNull();
  });

  it("a transaction means a used DB: no wizard, the key is set silently", async () => {
    await db.execute(
      "INSERT INTO transactions (date, amount, category_id) VALUES ('2026-11-12', 100, $1)",
      [await firstExpense()],
    );
    expect(await shouldOnboard(db)).toBe(false);
    expect(await getSetting(db, "onboarding_done")).toBe("1");
  });

  it("only a monthly budget is enough", async () => {
    await setSetting(db, "monthly_budget", "700000");
    expect(await shouldOnboard(db)).toBe(false);
  });

  it("a budget of 0 is not set", async () => {
    await setSetting(db, "monthly_budget", "0");
    expect(await shouldOnboard(db)).toBe(true);
  });

  it("only a category limit is enough", async () => {
    await db.execute(
      "UPDATE categories SET monthly_budget = 50000 WHERE id = $1",
      [await firstExpense()],
    );
    expect(await shouldOnboard(db)).toBe(false);
  });

  it.each([
    [
      "habit",
      "INSERT INTO habits (name, icon, type, frequency, start_date) VALUES ('A', '✅', 'check', 'daily', '2026-11-12')",
    ],
    [
      "goal",
      "INSERT INTO goals (type, name, icon, target_amount, priority, deadline) VALUES ('saving', 'A', '🎯', 1000, 1, '2027-01-01')",
    ],
  ])("a %s is enough", async (_label, sql) => {
    await db.execute(sql);
    expect(await shouldOnboard(db)).toBe(false);
  });

  it("a wizard left halfway comes back, though its first steps saved data (review)", async () => {
    expect(await shouldOnboard(db)).toBe(true);
    await setSetting(db, "monthly_budget", "700000"); // step 1 saved, app closed
    expect(await shouldOnboard(db)).toBe(true);
    expect(await getSetting(db, "onboarding_done")).toBeNull();
  });

  it("the key set means never again", async () => {
    await setSetting(db, "onboarding_done", "1");
    expect(await shouldOnboard(db)).toBe(false);
  });
});
