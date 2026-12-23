import { describe, expect, it } from "vitest";
import {
  accountBalance,
  accountOptions,
  moneyTotals,
  openingFor,
  parseBalance,
  validateTransferForm,
} from "./accounts";

const moves = {
  income: 1000,
  expense: 300,
  received: 50,
  sent: 200,
  invested: 100,
};

describe("CALC-13 account balance", () => {
  it("adds what came in and takes away what went out", () => {
    expect(accountBalance(5000, moves)).toBe(5450);
  });
  it("is unknown until the user says how much is there", () => {
    expect(accountBalance(null, moves)).toBeNull();
  });
  it("a corrected balance moves the opening one, not the transactions", () => {
    expect(accountBalance(openingFor(-700, moves), moves)).toBe(-700);
  });
});

describe("FIN-15 all the money", () => {
  it("sums the active accounts and investments and counts the unknown ones", () => {
    const account = (balance: number | null, archived_at: string | null) => ({
      balance,
      archived_at,
    });
    expect(
      moneyTotals(
        [
          account(1000, null),
          account(-200, null),
          account(null, null),
          account(null, "2026-12-01"),
        ],
        [{ value: 5000 }],
      ),
    ).toEqual({ accounts: 800, investments: 5000, total: 5800, unknown: 1 });
  });
});

describe("parseBalance", () => {
  it.each([
    ["0", 0],
    ["1 234,50", 123450],
    ["-50", -5000],
    ["−50,5", -5050], // the minus formatMoney prints
    ["", null],
    ["-", null],
    ["1,234", null],
  ])("%s → %s", (text, value) => expect(parseBalance(text)).toBe(value));
});

const list = [
  { id: 1, archived_at: null },
  { id: 2, archived_at: null },
  { id: 3, archived_at: "2026-12-01" },
];

describe("FIN-14 transfer form", () => {
  const values = {
    amount: "100",
    fromId: "1",
    toId: "2",
    date: "2026-12-23",
    note: " ",
  };
  it("accepts two different active accounts", () => {
    expect(validateTransferForm(values, list)).toEqual({
      ok: true,
      value: {
        amount: 10000,
        from_account_id: 1,
        to_account_id: 2,
        date: "2026-12-23",
        note: null,
      },
    });
  });
  it.each([
    [{ amount: "0" }, "amount"],
    [{ toId: "1" }, "same"],
    [{ toId: "3" }, "account"],
    [{ toId: "" }, "account"],
    [{ date: "2026-02-30" }, "date"],
  ])("refuses %o", (change, error) =>
    expect(validateTransferForm({ ...values, ...change }, list)).toEqual({
      ok: false,
      error,
    }),
  );
  it("an edited transfer keeps its archived account", () => {
    expect(accountOptions(list, 3).map((a) => a.id)).toEqual([1, 2, 3]);
    expect(
      validateTransferForm({ ...values, toId: "3" }, list, [1, 3]).ok,
    ).toBe(true);
  });
});
