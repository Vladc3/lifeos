import { beforeEach, expect, it } from "vitest";
import { listAccounts, setAccountBalance } from "./accounts";
import { loadDailyLimit } from "./dailyLimit";
import { goalSpending } from "./goals";
import { categoriesOver, loadMoneyToday } from "./moneyToday";
import { setSetting } from "./settings";
import { createTestDb, must } from "./testDb";
import {
  createTransaction,
  expensesBetween,
  listTransactions,
  monthExpenses,
  spentByDay,
  spentOn,
  updateTransaction,
} from "./transactions";
import type { Db } from "./types";

// FIN-19: a refund is money back in the category it was spent from.
const TODAY = "2027-02-10";
const CLOTHES = 1; // any expense category
const kc = (crowns: number) => crowns * 100;

let db: Db;
beforeEach(async () => {
  db = createTestDb();
});

const spend = (date: string, crowns: number, refund?: 0 | 1) =>
  createTransaction(db, {
    date,
    amount: kc(crowns),
    category_id: CLOTHES,
    note: null,
    account_id: 1,
    refund,
  });

it("lowers what the category and the month cost", async () => {
  await spend("2027-02-02", 2000);
  await spend("2027-02-09", 800, 1);
  expect(await monthExpenses(db, "2027-02")).toEqual({
    total: kc(1200),
    byCategory: { [CLOTHES]: kc(1200) },
  });
  expect((await goalSpending(db, "2027-02")).byCategory[CLOTHES]).toBe(
    kc(1200),
  );
});

it("a refund of last month's purchase makes the category negative", async () => {
  await spend("2027-01-20", 800);
  await spend("2027-02-02", 800, 1);
  expect((await expensesBetween(db, "2027-02-01", "2027-02-28")).total).toBe(
    -kc(800),
  );
});

it("comes back to the account", async () => {
  await spend("2027-02-02", 2000);
  await setAccountBalance(db, 1, kc(5000), TODAY);
  await spend(TODAY, 800, 1);
  const account = (await listAccounts(db, TODAY)).find((a) => a.id === 1);
  expect(must(account).balance).toBe(kc(5800));
});

it("takes the category back under its limit", async () => {
  await db.execute("UPDATE categories SET monthly_budget = $1 WHERE id = $2", [
    kc(1500),
    CLOTHES,
  ]);
  await spend("2027-02-02", 2000);
  expect(await categoriesOver(db, TODAY)).toHaveLength(1);
  await spend("2027-02-03", 800, 1);
  expect(await categoriesOver(db, TODAY)).toEqual([]);
});

it("is not spending: the day stays without any, a day never shows less than nothing", async () => {
  await spend("2027-02-02", 800, 1);
  await spend("2027-02-03", 100);
  await spend("2027-02-03", 30, 1);
  expect((await goalSpending(db, "2027-02")).spendDates).toEqual([
    "2027-02-03",
  ]);
  expect(await spentOn(db, "2027-02-02")).toBe(0);
  expect(await spentByDay(db, "2027-02-01", "2027-02-28")).toEqual({
    "2027-02-02": 0,
    "2027-02-03": kc(70),
  });
});

it("today's refund is spread over the days until the pay, like any money that came", async () => {
  // No pay set up: 19 days to the end of the month.
  await setAccountBalance(db, 1, kc(1900), TODAY);
  await spend(TODAY, 1900, 1);
  const money = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  expect(money.spentToday).toBe(0);
  expect(money.plan).toMatchObject({ state: "left", left: kc(200) });
});

it("works the same with a monthly budget", async () => {
  await setSetting(db, "monthly_budget", String(kc(3800)));
  await spend("2027-02-02", 3800);
  await spend(TODAY, 1900, 1);
  const limit = must((await loadDailyLimit(db, TODAY)) ?? undefined);
  expect(limit).toMatchObject({ spentBefore: kc(1900), spentToday: 0 });
});

it("a refund planned for later is not a bill and does not count before its day", async () => {
  await setAccountBalance(db, 1, kc(1900), TODAY);
  await setSetting(db, "monthly_budget", String(kc(3800)));
  await spend("2027-02-20", 500, 1);
  const money = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  expect(money.bills).toEqual([]);
  expect(must(money.budget ?? undefined).spentBefore).toBe(0);
});

it("is kept with the entry and an edit can turn it off", async () => {
  await spend("2027-02-02", 800, 1);
  const [saved] = await listTransactions(db, "2027-02");
  expect(saved.refund).toBe(1);
  await updateTransaction(db, saved.id, {
    date: saved.date,
    amount: saved.amount,
    category_id: saved.category_id,
    note: null,
  });
  expect((await listTransactions(db, "2027-02"))[0].refund).toBe(0);
});

it("bought and returned the same day: today is as if nothing happened", async () => {
  await setAccountBalance(db, 1, kc(1900), TODAY);
  await setSetting(db, "monthly_budget", String(kc(19000)));
  const before = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  await spend(TODAY, 240);
  await spend(TODAY, 240, 1);
  const after = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  expect(after).toEqual(before);
  expect(await spentOn(db, TODAY)).toBe(0);
});

it("a part returned the same day leaves the rest spent today", async () => {
  await setAccountBalance(db, 1, kc(1900), TODAY);
  await setSetting(db, "monthly_budget", String(kc(19000)));
  await spend(TODAY, 95);
  await spend(TODAY, 15, 1);
  const money = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  expect(money).toMatchObject({ spentToday: kc(80), money: kc(1900) });
  expect(money.budget).toMatchObject({ spentToday: kc(80), spentBefore: 0 });
});

it("money back for clothes does not hide today's lunch", async () => {
  await setAccountBalance(db, 1, kc(1900), TODAY);
  await createTransaction(db, {
    date: TODAY,
    amount: kc(20),
    category_id: 2,
    note: null,
    account_id: 1,
  });
  await spend(TODAY, 500, 1);
  const money = must((await loadMoneyToday(db, TODAY)) ?? undefined);
  expect(money).toMatchObject({ spentToday: kc(20), money: kc(2400) });
});
