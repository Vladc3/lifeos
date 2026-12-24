import { beforeEach, describe, expect, it } from "vitest";
import {
  createAccount,
  createTransfer,
  listAccounts,
  setAccountBalance,
  setEveryday,
} from "./accounts";
import { addDeposit, archiveGoal, createGoal } from "./goals";
import { createInvestment } from "./investments";
import {
  categoriesOver,
  loadMoneyToday,
  payChecked,
  payToCheck,
} from "./moneyToday";
import { createRecurring, generateRecurring } from "./recurring";
import { deleteAccount } from "./remove";
import { setSetting } from "./settings";
import { createTestDb, must } from "./testDb";
import { createTransaction, updateTransaction } from "./transactions";
import type { Db } from "./types";

const kc = (crowns: number) => crowns * 100;
const TODAY = "2027-02-01";
const FOOD = 1;
const WORK = 11;
const CHECKING = 1;
const CASH = 2;
const SAVINGS = 3;

let db: Db;
beforeEach(async () => {
  db = createTestDb();
});

const balance = (id: number, crowns: number) =>
  setAccountBalance(db, id, kc(crowns), TODAY);
const spend = (
  crowns: number,
  date = TODAY,
  account_id = CHECKING,
  category_id = FOOD,
) =>
  createTransaction(db, {
    date,
    amount: kc(crowns),
    category_id,
    account_id,
    note: null,
  });
const regular = (
  name: string,
  crowns: number,
  day_of_month: number,
  category_id = FOOD,
  account_id = CHECKING,
) =>
  createRecurring(
    db,
    { name, amount: kc(crowns), day_of_month, category_id, account_id },
    TODAY,
  );
const trip = (crowns: number) =>
  createGoal(db, {
    type: "saving",
    name: "Trip",
    icon: "x",
    target_amount: kc(crowns),
    target_days: null,
    category_id: null,
    deadline: "2027-02-28",
  });
const load = async (today = TODAY) =>
  must((await loadMoneyToday(db, today)) ?? undefined);

describe("migration 0013", () => {
  it("savings are not for everyday spending, whatever they are called", async () => {
    const old = createTestDb(12);
    await old.execute("UPDATE accounts SET name = 'Rezerva' WHERE id = 3");
    old.migrate();
    const accounts = await listAccounts(old, TODAY);
    expect(accounts.map((a) => a.everyday)).toEqual([1, 1, 0]);
  });

  it("a new account is for everyday spending until the user says otherwise", async () => {
    await createAccount(db, { name: "Tax", icon: "🏦" }, 0);
    await setEveryday(db, 4, false);
    expect((await listAccounts(db, TODAY))[3]?.everyday).toBe(0);
    await setEveryday(db, 4, true);
    expect((await listAccounts(db, TODAY))[3]?.everyday).toBe(1);
  });
});

describe("CALC-14 loadMoneyToday", () => {
  it("nothing without a balance and without a budget", async () => {
    expect(await loadMoneyToday(db, TODAY)).toBeNull();
  });

  it("everyday accounts minus the bills before payday", async () => {
    await balance(CHECKING, 3000);
    await balance(CASH, 880);
    await balance(SAVINGS, 50000);
    await regular("Pay", 30000, 10, WORK);
    await regular("Camp", 1250, 7);
    await regular("Rent", 9000, 12);
    expect(await load()).toMatchObject({
      source: "money",
      plan: { state: "left", perDay: Math.floor(kc(2630) / 9) },
      payday: "2027-02-10",
      until: "2027-02-10",
      days: 9,
      money: kc(3880),
      bills: [{ name: "Camp", amount: kc(1250), date: "2027-02-07" }],
      setAside: 0,
    });
  });

  it("without a regular income it counts to the end of the month", async () => {
    await balance(CHECKING, 2800);
    expect(await load()).toMatchObject({
      payday: null,
      until: "2027-03-01",
      days: 28,
      plan: { perDay: kc(100) },
    });
  });

  it("today's spending lowers what is left, not the day's share", async () => {
    await balance(CHECKING, 2800);
    await spend(60);
    expect(await load()).toMatchObject({
      money: kc(2800),
      spentToday: kc(60),
      plan: { state: "left", perDay: kc(100), left: kc(40) },
    });
  });

  it("a bill paid today does not eat today's share", async () => {
    await balance(CHECKING, 3800);
    await regular("Rent", 1000, 1);
    expect(await load()).toMatchObject({
      money: kc(2800),
      spentToday: 0,
      paidToday: kc(1000),
      plan: { left: kc(100) },
    });
  });

  it("an expense planned ahead counts at once, income not until it comes", async () => {
    await balance(CHECKING, 2800);
    await spend(1400, "2027-02-12");
    await spend(9000, "2027-02-12", CHECKING, WORK);
    const data = await load();
    expect(data.bills).toMatchObject([
      { amount: kc(1400), date: "2027-02-12" },
    ]);
    expect(data.plan).toMatchObject({ perDay: kc(50) });
  });

  it("tax paid from an account that is not for everyday changes nothing", async () => {
    await balance(CHECKING, 2800);
    await balance(SAVINGS, 5000);
    await spend(380, TODAY, SAVINGS);
    await regular("Tax", 500, 20, FOOD, SAVINGS);
    expect(await load()).toMatchObject({
      spentToday: 0,
      bills: [],
      plan: { left: kc(100) },
    });
  });

  it("goal money kept on an everyday account is not for spending", async () => {
    await balance(CHECKING, 2800);
    await trip(1400);
    // Not paid yet: this month's share waits.
    expect(await load()).toMatchObject({ setAside: kc(1400) });
    await addDeposit(db, 1, { date: TODAY, amount: kc(1400) }, TODAY, CHECKING);
    expect(await load()).toMatchObject({
      setAside: kc(1400),
      plan: { perDay: kc(50) },
    });
    // Buying it: the goal goes to the archive and the money is free again.
    await archiveGoal(db, 1, TODAY);
    expect(await load()).toMatchObject({ setAside: 0 });
  });

  it("moving the money to savings leaves the day's share alone", async () => {
    await balance(CHECKING, 2800);
    await balance(SAVINGS, 0);
    await trip(1400);
    const before = (await load()).plan;
    await createTransfer(db, {
      date: TODAY,
      amount: kc(1400),
      from_account_id: CHECKING,
      to_account_id: SAVINGS,
      note: null,
    });
    await addDeposit(db, 1, { date: TODAY, amount: kc(1400) }, TODAY, SAVINGS);
    expect((await load()).plan).toEqual(before);
  });

  it("this month's share for goals waits for a pay that still comes this month", async () => {
    await balance(CHECKING, 900);
    await regular("Pay", 30000, 10, WORK);
    await trip(1400);
    await createInvestment(
      db,
      {
        name: "ETF",
        icon: "x",
        monthly_deposit: kc(500),
      },
      0,
    );
    expect(await load()).toMatchObject({
      setAside: 0,
      plan: { perDay: kc(100) },
    });
  });

  it("bills over the money: says how much is missing", async () => {
    await balance(CHECKING, 1000);
    await regular("Rent", 9000, 12);
    expect((await load()).plan).toEqual({ state: "short", missing: kc(8000) });
  });

  it("the monthly budget is a ceiling: the smaller number wins", async () => {
    await balance(CHECKING, 28000);
    await setSetting(db, "monthly_budget", String(kc(2800)));
    expect(await load()).toMatchObject({
      source: "budget",
      plan: { state: "left", perDay: kc(100) },
    });
    await setSetting(db, "monthly_budget", String(kc(280000)));
    expect(await load()).toMatchObject({
      source: "money",
      plan: { perDay: kc(1000) },
    });
  });

  it("missing money is said before a budget that is over", async () => {
    await balance(CHECKING, 100);
    await spend(200);
    await setSetting(db, "monthly_budget", String(kc(50)));
    expect(await load()).toMatchObject({
      source: "money",
      plan: { state: "short", missing: kc(100) },
    });
  });

  it("only a budget, no balance: works as before (CALC-07)", async () => {
    await setSetting(db, "monthly_budget", String(kc(2800)));
    await spend(150);
    expect(await load()).toMatchObject({
      source: "budget",
      plan: { state: "over", perDay: kc(100), over: kc(50) },
      unknown: 2,
    });
  });
});

describe("SYS-05 an account with goal money", () => {
  it("cannot be deleted", async () => {
    await trip(1400);
    await addDeposit(db, 1, { date: TODAY, amount: 100 }, TODAY, CASH);
    expect(await deleteAccount(db, CASH)).toBe("in_use");
  });
});

describe("UX-01 categories over their limit", () => {
  it("only the ones over, with how much, this month only", async () => {
    await db.execute(
      "UPDATE categories SET monthly_budget = $1 WHERE id IN (1, 2)",
      [kc(1000)],
    );
    await spend(1200);
    await spend(1000, TODAY, CHECKING, 2);
    await spend(5000, "2027-01-31", CHECKING, 2);
    expect(await categoriesOver(db, TODAY)).toEqual([
      { name: "Jídlo", over: kc(200) },
    ]);
  });
});

describe("FIN-17 a pay booked by the plan", () => {
  const PAYDAY = "2027-02-10";
  beforeEach(async () => {
    await balance(CHECKING, 1000);
    await regular("Pay", 30000, 10, WORK);
    await regular("Rent", 9000, 10);
    await generateRecurring(db, PAYDAY);
  });

  it("asks once, a week long, and only about income", async () => {
    const pay = must((await payToCheck(db, PAYDAY)) ?? undefined);
    expect(pay).toMatchObject({ note: "Pay", amount: kc(30000), date: PAYDAY });
    expect(await payToCheck(db, "2027-02-16")).not.toBeNull();
    expect(await payToCheck(db, "2027-02-17")).toBeNull();
    await payChecked(db, pay.id);
    expect(await payToCheck(db, PAYDAY)).toBeNull();
  });

  it("a corrected amount is an answer", async () => {
    const pay = must((await payToCheck(db, PAYDAY)) ?? undefined);
    await updateTransaction(db, pay.id, { ...pay, amount: kc(28000) });
    expect(await payToCheck(db, PAYDAY)).toBeNull();
  });

  it("a pay moved to a later day is the next payday", async () => {
    const pay = must((await payToCheck(db, PAYDAY)) ?? undefined);
    await updateTransaction(db, pay.id, { ...pay, date: "2027-02-12" });
    expect(await payToCheck(db, PAYDAY)).toBeNull();
    expect(await load(PAYDAY)).toMatchObject({ payday: "2027-02-12", days: 2 });
  });
});
