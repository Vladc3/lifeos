import { describe, expect, it } from "vitest";
import type { HabitLog, HabitRule } from "./habits";
import {
  habitUnits,
  monthStats,
  planForWeek,
  reviewDue,
  weekResult,
  type StatsRow,
} from "./stats";

const TODAY = "2026-11-12"; // Thursday
const daily = (start_date: string): HabitRule => ({
  frequency: "daily",
  days_mask: null,
  weekly_target: null,
  start_date,
});
const weekly = (start_date: string, weekly_target: number): HabitRule => ({
  frequency: "weekly_count",
  days_mask: null,
  weekly_target,
  start_date,
});
const logs = (status: HabitLog["status"], ...dates: string[]): HabitLog[] =>
  dates.map((date) => ({ date, status, value: null }));

// Mon 26. 10.–Sun 1. 11.: 3 of 3, Mon 2.–Sun 8. 11.: 2 of 3, this week: 1 so far
const training = logs(
  "done",
  ...["2026-10-26", "2026-10-28", "2026-10-30"],
  ...["2026-11-03", "2026-11-05"],
  "2026-11-10",
);

describe("habitUnits (CALC-04, plan F6 G1)", () => {
  it("daily: rest is not planned, minimum is a success", () => {
    const own = [
      ...logs("done", "2026-11-02", "2026-11-03"),
      ...logs("minimum", "2026-11-04"),
      ...logs("rest", "2026-11-05"),
    ];
    // planned 2., 3., 4., 6., 7., 8. = 6, done 3
    expect(
      habitUnits(
        daily("2026-11-02"),
        [],
        own,
        "2026-11-02",
        "2026-11-08",
        TODAY,
      ),
    ).toEqual({ done: 3, planned: 6 });
  });

  it("weekly: a week belongs where it ends, the running week waits", () => {
    const rule = weekly("2026-10-26", 3);
    expect(
      habitUnits(rule, [], training, "2026-11-01", "2026-11-30", TODAY),
    ).toEqual({ done: 5, planned: 6 });
    expect(
      habitUnits(rule, [], training, "2026-10-01", "2026-10-31", TODAY),
    ).toEqual({ done: 0, planned: 0 });
  });

  it("weekly: extra successes do not lift a week over 100 %", () => {
    const own = logs("done", "2026-11-02", "2026-11-03", "2026-11-04");
    expect(
      habitUnits(
        weekly("2026-11-02", 2),
        [],
        own,
        "2026-11-01",
        "2026-11-30",
        TODAY,
      ),
    ).toEqual({ done: 2, planned: 2 });
  });
});

describe("weekResult (REV-02)", () => {
  const monday = "2026-11-09";

  it("daily: days up to yesterday, today only once it is done", () => {
    const own = logs("done", "2026-11-09", "2026-11-11");
    expect(weekResult(daily("2026-11-01"), [], own, monday, TODAY)).toEqual({
      done: 2,
      planned: 3,
      percent: 67,
    });
  });

  it("weekly: this week's successes against the target", () => {
    expect(
      weekResult(weekly("2026-10-26", 3), [], training, monday, TODAY),
    ).toEqual({ done: 1, planned: 3, percent: 33 });
  });

  it("weekly: 4 of 3 is 100 %", () => {
    const own = logs(
      "done",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
    );
    expect(
      weekResult(weekly("2026-10-26", 3), [], own, "2026-11-02", TODAY),
    ).toEqual({ done: 4, planned: 3, percent: 100 });
  });

  it("nothing to do that week: null (before the start or paused)", () => {
    expect(weekResult(daily("2026-11-16"), [], [], monday, TODAY)).toBeNull();
    const pause = [{ start_date: "2026-11-02", end_date: null }];
    expect(
      weekResult(weekly("2026-10-26", 3), pause, [], monday, TODAY),
    ).toBeNull();
  });
});

describe("weekResult agrees with Návyky (UX-01)", () => {
  const pause = [{ start_date: "2026-11-05", end_date: "2026-11-08" }];

  it("a past week cut by a pause is left out unless it was met", () => {
    const habit = weekly("2026-10-26", 3);
    expect(weekResult(habit, pause, [], "2026-11-02", TODAY)).toBeNull();
    const own = logs("done", "2026-11-02", "2026-11-03", "2026-11-04");
    expect(weekResult(habit, pause, own, "2026-11-02", TODAY)).toMatchObject({
      percent: 100,
    });
  });
});

describe("monthStats (HAB-08)", () => {
  const row = (
    name: string,
    identity: string | null,
    habit: HabitRule,
    own: HabitLog[],
  ): StatsRow => ({
    habit: { ...habit, name, icon: "✅", identity },
    pauses: [],
    logs: own,
  });
  const reader = "Jsem čtenář";
  const rows = [
    // 11 planned days up to yesterday, done 1.–5. → 5 of 11
    row(
      "Čtení",
      reader,
      daily("2026-11-01"),
      logs(
        "done",
        "2026-11-01",
        "2026-11-02",
        "2026-11-03",
        "2026-11-04",
        "2026-11-05",
      ),
    ),
    // start 10. 11.: planned 10., 11. and today done → 3 of 3
    row(
      "Zápisky",
      reader,
      daily("2026-11-10"),
      logs("done", "2026-11-10", "2026-11-11", "2026-11-12"),
    ),
    // 5 of 6 in November (see above)
    row("Trénink", "Jsem sportovec", weekly("2026-10-26", 3), training),
    row("Nezačal", "Jsem budoucí", daily("2026-11-20"), []),
  ];
  const stats = monthStats(rows, "2026-11", TODAY);

  it("month consistency pools all planned units: 13 of 20", () => {
    expect(stats.percent).toBe(65);
  });

  it("top habits by consistency, without one that had nothing planned", () => {
    expect(stats.top.map((t) => [t.name, t.percent])).toEqual([
      ["Zápisky", 100],
      ["Trénink", 83],
      ["Čtení", 45],
    ]);
  });

  it("at most 5 top habits", () => {
    const many = Array.from({ length: 7 }, () => rows[0]);
    expect(monthStats(many, "2026-11", TODAY).top).toHaveLength(5);
  });

  it("trend by days up to today, weekly habits left out", () => {
    expect(stats.trend).toHaveLength(12);
    expect(stats.trend[0]).toEqual({ day: 1, percent: 100 });
    expect(stats.trend[5]).toEqual({ day: 6, percent: 0 });
    expect(stats.trend[9]).toEqual({ day: 10, percent: 50 }); // Zápisky only
    expect(stats.trend[11]).toEqual({ day: 12, percent: 100 }); // open Čtení waits
  });

  it("votes: successful days per identity this month", () => {
    // reader 5 + 3, athlete 3., 5. and 10. 11.
    expect(stats.votes).toEqual([
      { identity: reader, count: 8 },
      { identity: "Jsem sportovec", count: 3 },
    ]);
  });

  it("no data: null and empty lists", () => {
    expect(monthStats([], "2026-11", TODAY)).toMatchObject({
      percent: null,
      top: [],
      votes: [],
    });
    expect(monthStats(rows, "2026-12", TODAY).trend).toEqual([]);
  });
});

describe("reviewDue (REV-01)", () => {
  it("only on Sunday and only without a review of that week", () => {
    const weeks = ["2026-11-02"];
    expect(reviewDue("2026-11-15", weeks)).toBe(true);
    expect(reviewDue("2026-11-15", [...weeks, "2026-11-09"])).toBe(false);
    expect(reviewDue("2026-11-14", weeks)).toBe(false);
  });
});

describe("planForWeek (UX-01)", () => {
  const review = (week_start: string, change_next: string) => ({
    week_start,
    change_next,
  });
  it("is what last week's look back wanted to change", () => {
    const reviews = [
      review("2026-11-09", "this week's own"),
      review("2026-11-02", "sleep by 23:00"),
      review("2026-10-26", "older"),
    ];
    expect(planForWeek(TODAY, reviews)).toBe("sleep by 23:00");
  });
  it("nothing from an older week or an empty answer", () => {
    expect(planForWeek(TODAY, [review("2026-10-26", "older")])).toBeNull();
    expect(planForWeek(TODAY, [review("2026-11-02", "")])).toBeNull();
  });
});

describe("a total for the week in statistics (HAB-12)", () => {
  const run: HabitRule = {
    ...weekly("2026-10-26", 1),
    per_week: 1,
    target_value: 25,
  };
  const km = (date: string, value: number): HabitLog => ({
    date,
    status: "done",
    value,
  });
  const own = [km("2026-10-28", 30), km("2026-11-04", 12.5)];

  it("the week says how much of how much", () => {
    expect(weekResult(run, [], own, "2026-11-02", TODAY)).toEqual({
      done: 12.5,
      planned: 25,
      percent: 50,
    });
  });

  it("25 km do not outweigh the other habits: a week is one thing to do", () => {
    expect(habitUnits(run, [], own, "2026-11-01", "2026-11-30", TODAY)).toEqual(
      { done: 1.5, planned: 2 },
    );
  });
});
