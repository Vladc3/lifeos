import { describe, expect, it } from "vitest";
import {
  archiveAccount,
  createAccount,
  createTransfer,
  deleteTransfer,
  lastUsedAccount,
  listAccounts,
  listInvestmentMoves,
  listTransfers,
  restoreAccount,
  setAccountBalance,
  updateAccount,
  updateTransfer,
} from "./accounts";
import { loadDailyLimit } from "./dailyLimit";
import { addInvestmentDeposit, createInvestment } from "./investments";
import { shouldOnboard } from "./onboarding";
import { createRecurring, generateRecurring } from "./recurring";
import { setSetting } from "./settings";
import { createTestDb } from "./testDb";
import {
  createTransaction,
  listTransactions,
  monthExpenses,
  updateTransaction,
} from "./transactions";
import type { Db } from "./types";

const TODAY = "2026-12-23";
const FOOD = 1;
const INCOME = 11;

const tx = (
  amount: number,
  category_id: number,
  account_id?: number,
  date = TODAY,
) => ({ amount, category_id, account_id, date, note: null });
const transfer = (amount: number, from: number, to: number, date = TODAY) => ({
  amount,
  from_account_id: from,
  to_account_id: to,
  date,
  note: null,
});
const balances = async (db: Db) =>
  (await listAccounts(db, TODAY)).map((a) => a.balance);

describe("migration 0010 on a used database", () => {
  async function used() {
    const db = createTestDb(9);
    await db.execute(
      "INSERT INTO recurring (name, amount, category_id, day_of_month, first_month) VALUES ('Nájem', 70000, 1, 28, '2026-12')",
    );
    await db.execute(
      "INSERT INTO investments (name, icon, base_value, monthly_deposit) VALUES ('ETF', 'x', 0, 50000)",
    );
    await db.execute(
      "INSERT INTO investment_deposits (investment_id, date, amount) VALUES (1, '2026-12-02', 20000)",
    );
    for (const [date, amount, category] of [
      ["2026-12-01", 30000, FOOD],
      ["2026-12-10", 900000, INCOME],
      [TODAY, 5000, FOOD],
    ])
      await db.execute(
        "INSERT INTO transactions (date, amount, category_id) VALUES ($1, $2, $3)",
        [date, amount, category],
      );
    await setSetting(db, "monthly_budget", "1500000");
    return db;
  }

  it("the daily limit and the month stay the same to the haléř", async () => {
    const db = await used();
    const oldSpent = await db.select(
      "SELECT sum(amount) AS s, count(*) AS n FROM transactions",
    );
    db.migrate();
    expect(
      await db.select(
        "SELECT sum(amount) AS s, count(*) AS n FROM transactions",
      ),
    ).toEqual(oldSpent);
    expect((await monthExpenses(db, "2026-12")).total).toBe(35000);
    // (15 000 − 300 − 700 rent − 500 investment) ÷ 9 days, today's 50 aside
    expect(await loadDailyLimit(db, TODAY)).toMatchObject({
      spentBefore: 30000,
      reserved: 120000,
      spentToday: 5000,
      daysLeft: 9,
    });
  });

  it("puts everything on Běžný and leaves old investment deposits out", async () => {
    const db = await used();
    db.migrate();
    const accounts = await listAccounts(db, TODAY);
    expect(accounts.map((a) => a.name)).toEqual([
      "Běžný",
      "Hotovost",
      "Spořicí",
    ]);
    expect(accounts[0].moves).toEqual({
      income: 900000,
      expense: 35000,
      received: 0,
      sent: 0,
      invested: 0,
    });
    expect(await balances(db)).toEqual([null, null, null]);
    await generateRecurring(db, "2026-12-28");
    const rows = await db.select<{ account_id: number }[]>(
      "SELECT DISTINCT account_id FROM transactions",
    );
    expect(rows).toEqual([{ account_id: 1 }]);
  });
});

describe("FIN-13 accounts", () => {
  it("the balance follows transactions, transfers and investments up to today", async () => {
    const db = createTestDb();
    await setAccountBalance(db, 1, 100000, TODAY);
    await setAccountBalance(db, 2, 0, TODAY);
    await createTransaction(db, tx(30000, FOOD, 1));
    await createTransaction(db, tx(5000, INCOME, 2));
    await createTransaction(db, tx(99999, FOOD, 1, "2026-12-24")); // future
    await createTransfer(db, transfer(20000, 1, 2));
    await createInvestment(
      db,
      { name: "ETF", icon: "x", monthly_deposit: 0 },
      0,
    );
    await addInvestmentDeposit(db, 1, {
      date: TODAY,
      amount: 10000,
      account_id: 1,
    });
    await addInvestmentDeposit(db, 1, { date: TODAY, amount: 777 }); // from elsewhere
    expect(await balances(db)).toEqual([40000, 25000, null]);
    expect(await listInvestmentMoves(db, "2026-12")).toMatchObject([
      { amount: 10000, account_id: 1, name: "ETF" },
    ]);
  });

  it("correcting the balance keeps the transactions", async () => {
    const db = createTestDb();
    await createTransaction(db, tx(30000, FOOD, 1));
    await setAccountBalance(db, 1, 50000, TODAY);
    expect((await balances(db))[0]).toBe(50000);
    expect(await listTransactions(db, "2026-12")).toHaveLength(1);
    await createTransaction(db, tx(1000, FOOD, 1));
    expect((await balances(db))[0]).toBe(49000);
  });

  it("active names are unique, an archived one can be used again", async () => {
    const db = createTestDb();
    const input = { name: "Revolut", icon: "💳" };
    expect(await createAccount(db, input, 100)).toBe("ok");
    expect(await createAccount(db, input, 0)).toBe("name_taken");
    expect(await updateAccount(db, 1, input)).toBe("name_taken");
    expect(await updateAccount(db, 4, { ...input, icon: "🏦" })).toBe("ok");
    await setAccountBalance(db, 4, 0, TODAY);
    expect(await archiveAccount(db, 4, TODAY)).toBe("ok");
    expect(await createAccount(db, input, 0)).toBe("ok");
    expect(await restoreAccount(db, 4)).toBe("name_taken");
  });

  it("only an empty account without an active payment is archived, never the last", async () => {
    const db = createTestDb();
    await setAccountBalance(db, 2, 100, TODAY);
    expect(await archiveAccount(db, 2, TODAY)).toBe("not_empty");
    await createRecurring(
      db,
      {
        name: "Fio",
        amount: 1,
        category_id: FOOD,
        day_of_month: 28,
        account_id: 3,
      },
      TODAY,
    );
    expect(await archiveAccount(db, 3, TODAY)).toBe("in_use");
    await db.execute("UPDATE recurring SET archived_at = $1", [TODAY]);
    expect(await archiveAccount(db, 3, TODAY)).toBe("ok");
    expect(await archiveAccount(db, 1, TODAY)).toBe("ok");
    await setAccountBalance(db, 2, 0, TODAY);
    expect(await archiveAccount(db, 2, TODAY)).toBe("last");
  });

  it("money dated later blocks archiving too, it would vanish from the total", async () => {
    const db = createTestDb();
    await createTransaction(db, tx(100, INCOME, 2, "2026-12-31"));
    expect(await archiveAccount(db, 2, TODAY)).toBe("not_empty");
  });

  it("offers the account used last, an archived one never", async () => {
    const db = createTestDb();
    expect(await lastUsedAccount(db)).toBe(1);
    await createTransaction(db, tx(100, FOOD, 2));
    expect(await lastUsedAccount(db)).toBe(2);
    await db.execute("UPDATE accounts SET archived_at = $1 WHERE id = 2", [
      TODAY,
    ]);
    expect(await lastUsedAccount(db)).toBe(1);
  });

  it("a recurring payment lands on its account", async () => {
    const db = createTestDb();
    await createRecurring(
      db,
      {
        name: "Spoření",
        amount: 500,
        category_id: FOOD,
        day_of_month: 23,
        account_id: 3,
      },
      TODAY,
    );
    await generateRecurring(db, TODAY);
    expect((await listTransactions(db, "2026-12"))[0].account_id).toBe(3);
  });

  it("an edit without an account does not move the transaction", async () => {
    const db = createTestDb();
    await createTransaction(db, tx(100, FOOD, 2));
    await updateTransaction(db, 1, tx(200, FOOD));
    expect((await listTransactions(db, "2026-12"))[0]).toMatchObject({
      amount: 200,
      account_id: 2,
    });
  });

  it("a filled-in balance counts as a used database (ONB-01)", async () => {
    const db = createTestDb();
    await setAccountBalance(db, 1, 100, TODAY);
    expect(await shouldOnboard(db)).toBe(false);
  });
});

describe("FIN-14 transfers", () => {
  it("are neither income nor expense", async () => {
    const db = createTestDb();
    await setSetting(db, "monthly_budget", "1500000");
    const before = await loadDailyLimit(db, TODAY);
    await createTransfer(db, transfer(50000, 1, 2));
    expect(await loadDailyLimit(db, TODAY)).toEqual(before);
    expect((await monthExpenses(db, "2026-12")).total).toBe(0);
  });

  it("list, edit and delete", async () => {
    const db = createTestDb();
    await createTransfer(db, transfer(100, 1, 2, "2026-11-30"));
    await createTransfer(db, transfer(200, 1, 3));
    const [row] = await listTransfers(db, "2026-12");
    expect(row).toMatchObject({ amount: 200, to_account_id: 3 });
    await updateTransfer(db, row.id, transfer(300, 2, 3));
    expect((await listTransfers(db, "2026-12"))[0]).toMatchObject({
      amount: 300,
      from_account_id: 2,
    });
    await deleteTransfer(db, row.id);
    expect(await listTransfers(db, "2026-12")).toEqual([]);
  });

  it("the database refuses a transfer to the same account or of nothing", async () => {
    const db = createTestDb();
    await expect(createTransfer(db, transfer(1, 1, 1))).rejects.toThrow();
    await expect(createTransfer(db, transfer(0, 1, 2))).rejects.toThrow();
    await expect(createTransfer(db, transfer(1, 1, 99))).rejects.toThrow();
  });
});
