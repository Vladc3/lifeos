import { describe, expect, test } from "vitest";
import { billsBefore, nextIncomeDate, untilPayday } from "./untilPayday";

const payment = {
  id: 1,
  name: "Rent",
  amount: 1000,
  kind: "expense" as const,
  day_of_month: 5,
  first_month: "2027-01",
  archived_at: null,
};
const pay = { ...payment, id: 9, name: "Pay", kind: "income" as const };

describe("CALC-14 nextIncomeDate", () => {
  test("the nearest income after today, over the end of the month", () => {
    const incomes = [
      { ...pay, day_of_month: 10 },
      { ...pay, day_of_month: 28 },
    ];
    expect(nextIncomeDate(incomes, "2027-02-01")).toBe("2027-02-10");
    expect(nextIncomeDate(incomes, "2027-02-28")).toBe("2027-03-10");
  });

  test("income due today has already come, the next one is in a month", () => {
    expect(nextIncomeDate([{ ...pay, day_of_month: 31 }], "2027-01-31")).toBe(
      "2027-02-28",
    );
  });

  test("a payment that starts later counts from its first month", () => {
    expect(
      nextIncomeDate([{ ...pay, first_month: "2027-04" }], "2027-02-01"),
    ).toBe("2027-04-05");
  });

  test("expenses and archived incomes are no payday", () => {
    expect(
      nextIncomeDate(
        [payment, { ...pay, archived_at: "2027-01-02" }],
        "2027-02-01",
      ),
    ).toBeNull();
  });
});

describe("CALC-14 billsBefore", () => {
  test("after today and before payday, by date, over the end of the month", () => {
    const bills = [
      payment,
      { ...payment, id: 2, name: "Phone", day_of_month: 25 },
    ];
    expect(billsBefore(bills, [], "2027-01-20", "2027-02-10")).toEqual([
      { name: "Phone", amount: 1000, date: "2027-01-25" },
      { name: "Rent", amount: 1000, date: "2027-02-05" },
    ]);
  });

  test("today's bill is already paid, one on payday waits for the pay", () => {
    expect(billsBefore([payment], [], "2027-02-05", "2027-03-05")).toEqual([]);
  });

  test("a month that was already paid is not paid again", () => {
    const runs = [{ recurring_id: 1, month: "2027-02" }];
    expect(billsBefore([payment], runs, "2027-02-01", "2027-02-10")).toEqual(
      [],
    );
  });
});

describe("CALC-14 untilPayday", () => {
  const input = {
    money: 388030,
    bills: 215000,
    setAside: 0,
    days: 9,
    spentToday: 0,
  };

  test("Jana: money until payday, not the month's budget", () => {
    expect(untilPayday(input)).toEqual({
      state: "left",
      perDay: 19225,
      left: 19225,
    });
  });

  test("over today says what tomorrow looks like", () => {
    expect(untilPayday({ ...input, spentToday: 29225 })).toEqual({
      state: "over",
      perDay: 19225,
      over: 10000,
      tomorrow: 17975,
    });
  });

  test("spending exactly the day's money is not over", () => {
    expect(untilPayday({ ...input, spentToday: 19225 })).toMatchObject({
      state: "left",
      left: 0,
    });
  });

  test("bills bigger than the money: how much is missing, never a zero", () => {
    expect(untilPayday({ ...input, bills: 400000, spentToday: 1000 })).toEqual({
      state: "short",
      missing: 12970,
    });
  });

  test("on the last day before payday there is no tomorrow to promise", () => {
    expect(
      untilPayday({
        money: 1000,
        bills: 0,
        setAside: 0,
        days: 1,
        spentToday: 1000,
      }),
    ).toEqual({ state: "left", perDay: 1000, left: 0 });
  });

  test("money set aside in goals is not for spending", () => {
    expect(untilPayday({ ...input, setAside: 173030 })).toEqual({
      state: "left",
      perDay: 0,
      left: 0,
    });
  });
});
