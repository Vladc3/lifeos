import { describe, expect, it } from "vitest";
import {
  dayItems,
  monthGrid,
  occursOn,
  plannedPayments,
  shiftSeries,
  splitSeries,
  validateEventForm,
  weekDays,
  type EventForm,
  type EventInput,
  type PlannedEvent,
} from "./planner";

const event = (change: Partial<PlannedEvent> = {}): PlannedEvent => ({
  id: 1,
  title: "Lecture",
  date: "2026-01-05", // Monday
  start: "09:00",
  end: "10:30",
  repeat: null,
  until: null,
  skips: "",
  remind: null,
  ...change,
});
const days = (e: PlannedEvent, dates: string[]) =>
  dates.filter((d) => occursOn(e, d));

describe("occursOn (KAL-04)", () => {
  it("a single event is only on its day", () => {
    const around = ["2026-01-04", "2026-01-05", "2026-01-06", "2026-01-12"];
    expect(days(event(), around)).toEqual(["2026-01-05"]);
  });
  it("daily up to and including the last day, never before the first", () => {
    const e = event({ repeat: "daily", until: "2026-01-07" });
    const around = [4, 5, 6, 7, 8].map((d) => `2026-01-0${d}`);
    expect(days(e, around)).toEqual(["2026-01-05", "2026-01-06", "2026-01-07"]);
  });
  it("weekly on the same weekday, over the change to summer time", () => {
    const e = event({ repeat: "weekly" });
    expect(
      days(e, ["2025-12-29", "2026-01-12", "2026-01-13", "2026-03-30"]),
    ).toEqual(["2026-01-12", "2026-03-30"]);
  });
  it("monthly on the 31st is on the last day of a shorter month", () => {
    const e = event({ date: "2026-01-31", repeat: "monthly" });
    expect(
      days(e, ["2026-02-27", "2026-02-28", "2026-03-28", "2026-03-31"]),
    ).toEqual(["2026-02-28", "2026-03-31"]);
  });
  it("yearly on the same day, 29 February on the last one", () => {
    const e = event({ date: "2024-02-29", repeat: "yearly" });
    expect(
      days(e, [
        "2024-03-29",
        "2026-02-28",
        "2027-03-01",
        "2028-02-28",
        "2028-02-29",
      ]),
    ).toEqual(["2026-02-28", "2028-02-29"]);
  });
  it("a day taken out is left out", () => {
    const e = event({ repeat: "weekly", skips: "2026-01-12,2026-01-26," });
    expect(days(e, ["2026-01-12", "2026-01-19", "2026-01-26"])).toEqual([
      "2026-01-19",
    ]);
  });
});

describe("monthGrid, weekDays (KAL-03)", () => {
  it("whole weeks from Monday", () => {
    const grid = monthGrid("2026-12", 1);
    expect([grid[0], grid[grid.length - 1]]).toEqual([
      "2026-11-30",
      "2027-01-03",
    ]);
    expect(grid).toHaveLength(35);
  });
  it("whole weeks from Sunday", () => {
    const grid = monthGrid("2026-12", 7);
    expect([grid[0], grid[grid.length - 1]]).toEqual([
      "2026-11-29",
      "2027-01-02",
    ]);
  });
  it("a month that fits four weeks, and one that needs six", () => {
    expect(monthGrid("2027-02", 1)).toHaveLength(28);
    expect(monthGrid("2026-08", 1)).toHaveLength(42);
  });
  it("the week a day is in, by the first day", () => {
    expect(weekDays("2026-12-27", 1)[0]).toBe("2026-12-21"); // a Sunday
    expect(weekDays("2026-12-27", 7)[0]).toBe("2026-12-27");
    expect(weekDays("2026-12-26", 7)[0]).toBe("2026-12-20");
  });
});

describe("shiftSeries (KAL-04, all days of a repeating event)", () => {
  const e = event({ repeat: "weekly", skips: "2026-01-12," });
  const input: EventInput = {
    title: e.title,
    date: e.date,
    start: e.start,
    end: e.end,
    repeat: e.repeat,
    until: e.until,
    remind: e.remind,
  };
  it("moves the start and the days taken out by the same step", () => {
    // The Monday of 19 Jan was moved to Wednesday 21 Jan.
    expect(
      shiftSeries(e, "2026-01-19", { ...input, date: "2026-01-21" }),
    ).toMatchObject({ date: "2026-01-07", skips: "2026-01-14," });
  });
  it("another title does not move the start", () => {
    expect(
      shiftSeries(e, "2026-01-19", {
        ...input,
        title: "Lab",
        date: "2026-01-19",
      }),
    ).toMatchObject({
      title: "Lab",
      date: "2026-01-05",
      skips: "2026-01-12,",
    });
  });
  it("no longer repeating stays on the day it was opened from", () => {
    expect(
      shiftSeries(e, "2026-01-19", {
        ...input,
        repeat: null,
        date: "2026-01-19",
      }),
    ).toMatchObject({ date: "2026-01-19", repeat: null, skips: "" });
  });
});

describe("validateEventForm (KAL-04)", () => {
  const form = (change: Partial<EventForm> = {}): EventForm => ({
    title: " Dentist ",
    date: "2026-12-28",
    allDay: false,
    start: "09:00",
    end: "09:45",
    repeat: "",
    until: "",
    remind: "",
    ...change,
  });
  it("trims the title and leaves out what does not apply", () => {
    expect(validateEventForm(form({ until: "2027-01-01" }))).toEqual({
      ok: true,
      value: {
        title: "Dentist",
        date: "2026-12-28",
        start: "09:00",
        end: "09:45",
        repeat: null,
        until: null,
        remind: null,
      },
    });
    expect(validateEventForm(form({ allDay: true }))).toMatchObject({
      value: { start: null, end: null },
    });
    expect(validateEventForm(form({ end: "" }))).toMatchObject({
      value: { start: "09:00", end: null },
    });
  });
  it("a reminder of an all-day event is that day or the day before (KAL-06)", () => {
    const remind = (value: EventForm["remind"], allDay: boolean) => {
      const result = validateEventForm(form({ remind: value, allDay }));
      return result.ok && result.value.remind;
    };
    expect([remind("10", false), remind("10", true)]).toEqual([10, 0]);
    expect([remind("1440", true), remind("", true)]).toEqual([1440, null]);
  });
  it.each([
    ["title", { title: "  " }],
    ["title", { title: "x".repeat(81) }],
    ["date", { date: "" }],
    ["start", { start: "" }],
    ["end", { end: "09:00" }],
    ["until", { repeat: "weekly", until: "2026-12-27" }],
  ] as const)("refuses a wrong %s", (error, change) => {
    expect(validateEventForm(form(change))).toEqual({ ok: false, error });
  });
});

it("all days: a series opened late can end before that day, not before its first", () => {
  const form: EventForm = {
    title: "Football",
    date: "2027-02-03",
    allDay: true,
    start: "",
    end: "",
    repeat: "weekly",
    until: "2027-01-27",
    remind: "",
  };
  expect(validateEventForm(form).ok).toBe(false);
  expect(validateEventForm(form, "2027-01-06").ok).toBe(true);
  expect(
    validateEventForm({ ...form, until: "2027-01-05" }, "2027-01-06").ok,
  ).toBe(false);
});

describe("an event over midnight (KAL-04)", () => {
  const shift = event({ title: "Shift", start: "22:00", end: "06:00" });
  const on = (date: string, e = shift) =>
    dayItems(date, {
      tasks: [],
      events: [e],
      external: {},
      payments: [],
      goals: [],
    }).map((i) => i.kind === "event" && [i.on, i.start, i.end]);
  it("is allowed and shows its end on the next day", () => {
    const form = { title: "Shift", date: "2026-01-05", allDay: false };
    expect(
      validateEventForm({
        ...form,
        start: "22:00",
        end: "06:00",
        repeat: "",
        until: "",
        remind: "",
      }).ok,
    ).toBe(true);
    expect(on("2026-01-05")).toEqual([["2026-01-05", "22:00", "06:00"]]);
    expect(on("2026-01-06")).toEqual([["2026-01-05", null, "06:00"]]);
    expect(on("2026-01-07")).toEqual([]);
  });
  it("to midnight sharp does not reach the next day", () => {
    expect(on("2026-01-06", { ...shift, end: "00:00" })).toEqual([]);
  });
  it("every night: the end of the last one and the start of the next", () => {
    expect(on("2026-01-06", { ...shift, repeat: "daily" })).toEqual([
      ["2026-01-05", null, "06:00"],
      ["2026-01-06", "22:00", "06:00"],
    ]);
  });
});

describe("splitSeries (KAL-04, this day and later)", () => {
  const e = event({
    repeat: "weekly",
    skips: "2026-01-12,2026-01-26,",
    until: "2026-06-29",
  });
  const input = (change: Partial<EventInput>): EventInput => ({
    title: e.title,
    date: "2026-01-19",
    start: e.start,
    end: e.end,
    repeat: e.repeat,
    until: e.until,
    remind: e.remind,
    ...change,
  });
  it("the new series starts on the day, later days taken out stay out", () => {
    expect(
      splitSeries(e, "2026-01-19", input({ date: "2026-01-20" })),
    ).toMatchObject({ date: "2026-01-20", skips: "2026-01-27," });
  });
  it("one that no longer repeats is a single event", () => {
    expect(
      splitSeries(e, "2026-01-19", input({ repeat: null, until: null })),
    ).toMatchObject({ date: "2026-01-19", repeat: null, skips: "" });
  });
  it("monthly on the 31st, split in February, is on the 31st in March", () => {
    const monthly = event({ date: "2026-01-31", repeat: "monthly" });
    const next = {
      id: 2,
      ...splitSeries(
        monthly,
        "2026-02-28",
        input({ date: "2026-02-28", repeat: "monthly", until: null }),
      ),
    };
    expect(
      days(next, ["2026-01-31", "2026-02-28", "2026-03-28", "2026-03-31"]),
    ).toEqual(["2026-02-28", "2026-03-31"]);
  });
});

describe("plannedPayments (KAL-03)", () => {
  const rent = {
    id: 1,
    name: "Rent",
    amount: 90000,
    kind: "expense" as const,
    day_of_month: 31,
    first_month: "2026-12",
    archived_at: null,
  };
  const dates = (
    payment: typeof rent,
    runs: { recurring_id: number; month: string }[] = [],
  ) =>
    plannedPayments(
      [payment],
      runs,
      "2026-11-30",
      "2027-03-07",
      "2026-12-24",
    ).map((p) => p.date);
  it("is on its day in every month to come, the last day of a shorter one", () => {
    expect(dates(rent)).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
  });
  it("not in the past or today, those are entries already", () => {
    expect(dates({ ...rent, day_of_month: 24 })[0]).toBe("2027-01-24");
  });
  it("not when it was already paid (FIN-17) or archived", () => {
    expect(dates(rent, [{ recurring_id: 1, month: "2026-12" }])[0]).toBe(
      "2027-01-31",
    );
    expect(
      plannedPayments(
        [{ ...rent, archived_at: "2026-12-01" }],
        [],
        "2026-12-01",
        "2027-01-31",
        "2026-12-24",
      ),
    ).toEqual([]);
  });
});

describe("dayItems (KAL-03)", () => {
  it("events first, all day ones before those with a time; own and added together", () => {
    const items = dayItems("2026-01-05", {
      tasks: [
        { id: 9, date: "2026-01-05", title: "Essay", done: 0, position: 1 },
      ],
      events: [
        event({ id: 1, title: "Lunch", start: "12:00", end: null }),
        event({ id: 2, title: "Holiday", start: null, end: null }),
        event({ id: 3, title: "Other day", date: "2026-01-06" }),
      ],
      external: {
        "2026-01-05": [
          { title: "Standup", allDay: false, start: "08:30", end: "08:45" },
          { title: "Until six", allDay: false, start: null, end: "06:00" },
          { title: "Fair", allDay: true, start: null, end: null },
        ],
      },
      payments: [
        {
          key: "p1",
          date: "2026-01-05",
          name: "Rent",
          amount: 1,
          kind: "expense",
        },
      ],
      goals: [{ id: 4, name: "Holiday fund", deadline: "2026-01-05" }],
    });
    expect(items.map((i) => i.title)).toEqual([
      "Holiday",
      "Fair",
      "Until six",
      "Standup",
      "Lunch",
      "Holiday fund",
      "Essay",
      "Rent",
    ]);
  });
});
