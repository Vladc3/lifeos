import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import {
  consistency,
  dayStatuses,
  establishGap,
  nearestToEstablish,
  reachesEstablished,
  habitStreak,
  isLoggable,
  isScheduled,
  needsToday,
  cellClick,
  nextCellStatus,
  noSpendLogs,
  weekSuccesses,
  statusForValue,
  weekAmount,
  weekResults,
  type ClickableHabit,
  type HabitRule,
  type HabitLog,
  type Pause,
} from "./habits";

const TODAY = "2026-10-26"; // Monday

const daily = (start_date: string): HabitRule => ({
  frequency: "daily",
  days_mask: null,
  weekly_target: null,
  start_date,
});

// One char per day from `start`: d done, m minimum, r rest, x nothing logged.
function logs(start: string, pattern: string): HabitLog[] {
  const status = { d: "done", m: "minimum", r: "rest" } as const;
  return [...pattern].flatMap((c, i) =>
    c in status
      ? [
          {
            date: addDays(start, i),
            status: status[c as keyof typeof status],
            value: null,
          },
        ]
      : [],
  );
}

// Pattern for the days that end yesterday; today has no log unless given.
function streakOf(pattern: string, todayLog = "", pauses: Pause[] = []) {
  const start = addDays(TODAY, -pattern.length);
  return habitStreak(
    daily(start),
    pauses,
    logs(start, pattern + todayLog),
    TODAY,
  );
}

describe("isScheduled (CALC-01)", () => {
  it("daily: every day from start_date, not before", () => {
    const habit = daily("2026-10-10");
    expect(isScheduled(habit, [], "2026-10-09")).toBe(false);
    expect(isScheduled(habit, [], "2026-10-10")).toBe(true);
    expect(isScheduled(habit, [], "2026-10-11")).toBe(true);
  });

  it("days: only weekdays in days_mask (bit 0 = Monday)", () => {
    const habit: HabitRule = {
      ...daily("2026-10-01"),
      frequency: "days",
      days_mask: 0b0000101, // Monday, Wednesday
    };
    expect(isScheduled(habit, [], "2026-10-26")).toBe(true); // Mon
    expect(isScheduled(habit, [], "2026-10-27")).toBe(false); // Tue
    expect(isScheduled(habit, [], "2026-10-28")).toBe(true); // Wed
    expect(isScheduled(habit, [], "2026-11-01")).toBe(false); // Sun
  });

  it("not in a pause (inclusive), nor after an open pause began", () => {
    const habit = daily("2026-10-01");
    const closed = [{ start_date: "2026-10-10", end_date: "2026-10-12" }];
    expect(isScheduled(habit, closed, "2026-10-09")).toBe(true);
    expect(isScheduled(habit, closed, "2026-10-10")).toBe(false);
    expect(isScheduled(habit, closed, "2026-10-12")).toBe(false);
    expect(isScheduled(habit, closed, "2026-10-13")).toBe(true);
    const open = [{ start_date: "2026-10-20", end_date: null }];
    expect(isScheduled(habit, open, "2026-10-19")).toBe(true);
    expect(isScheduled(habit, open, "2026-12-31")).toBe(false);
  });

  it("weekly_count has no scheduled days (evaluated by weeks)", () => {
    const habit: HabitRule = {
      ...daily("2026-10-01"),
      frequency: "weekly_count",
      weekly_target: 3,
    };
    expect(isScheduled(habit, [], "2026-10-26")).toBe(false);
  });
});

describe("dayStatuses (CALC-02, the single source of day states)", () => {
  const habit = daily("2026-10-20");
  const statuses = dayStatuses(
    habit,
    [],
    [
      { date: "2026-10-21", status: "done", value: null },
      { date: "2026-10-22", status: "minimum", value: null },
      { date: "2026-10-23", status: "rest", value: null },
      { date: "2026-10-28", status: "rest", value: null },
      { date: "2026-10-19", status: "done", value: null }, // before start
    ],
    "2026-10-19",
    "2026-10-29",
    TODAY,
  );

  it("maps every day of the range", () => {
    expect([...statuses.entries()]).toEqual([
      ["2026-10-19", "unscheduled"],
      ["2026-10-20", "missed"], // past, no log
      ["2026-10-21", "done"],
      ["2026-10-22", "minimum"],
      ["2026-10-23", "rest"],
      ["2026-10-24", "missed"],
      ["2026-10-25", "missed"],
      ["2026-10-26", "pending"], // today, no log
      ["2026-10-27", "pending"], // future
      ["2026-10-28", "rest"],
      ["2026-10-29", "pending"],
    ]);
  });

  it("today: success when logged, otherwise pending (a stored miss too)", () => {
    const today = (status: HabitLog["status"]) =>
      dayStatuses(
        habit,
        [],
        [{ date: TODAY, status, value: null }],
        TODAY,
        TODAY,
        TODAY,
      ).get(TODAY);
    expect(today("done")).toBe("done");
    expect(today("rest")).toBe("rest");
    expect(today("missed")).toBe("pending");
  });
});

describe("habitStreak (CALC-02, CALC-03 nikdy dvakrát)", () => {
  it.each([
    ["ddxd", 3, false], // PRD: ✓ ✓ ✗ ✓ = 3
    ["ddxx", 0, false], // PRD: ✓ ✓ ✗ ✗ = 0
    ["dxxdd", 2, false],
    ["xrx", 0, false], // rest between misses does not save the streak
    ["drd", 2, false], // rest neither breaks nor adds
    ["dr", 1, false], // rest right before today is not a miss
    ["rx", 0, false], // one miss after a rest, nothing to lose: not at risk
    ["mm", 2, false], // minimum is a success
    ["dddx", 3, true], // one miss: streak kept, at risk
    ["", 0, false], // started today
  ])("%j, today pending → %d, at risk %s", (pattern, streak, atRisk) => {
    expect(streakOf(pattern)).toEqual({ streak, atRisk });
  });

  it("counts today once it is a success", () => {
    expect(streakOf("ddd", "d")).toEqual({ streak: 4, atRisk: false });
    expect(streakOf("ddx", "d")).toEqual({ streak: 3, atRisk: false });
  });

  it("skips unscheduled days between two misses: still two in a row = 0", () => {
    // Mon/Wed/Fri habit; misses on Fri 23 and Mon 26 with the weekend between
    const habit: HabitRule = {
      ...daily("2026-10-19"),
      frequency: "days",
      days_mask: 0b0010101,
    };
    const result = habitStreak(
      habit,
      [],
      logs("2026-10-19", "d.d"), // Mon 19, Wed 21 done; Fri 23 missed
      "2026-10-27", // Tue: Mon 26 missed too
    );
    expect(result).toEqual({ streak: 0, atRisk: false });
  });

  it("a pause between two misses does not separate them", () => {
    const start = addDays(TODAY, -6);
    const pause = [
      { start_date: addDays(TODAY, -3), end_date: addDays(TODAY, -2) },
    ];
    // days -6..-1: d d x [pause pause] x
    const result = habitStreak(daily(start), pause, logs(start, "ddx"), TODAY);
    expect(result).toEqual({ streak: 0, atRisk: false });
  });

  it("a pause keeps the streak as it was (HAB-02)", () => {
    const start = addDays(TODAY, -5);
    const pause = [{ start_date: addDays(TODAY, -2), end_date: null }];
    expect(habitStreak(daily(start), pause, logs(start, "ddd"), TODAY)).toEqual(
      { streak: 3, atRisk: false },
    );
  });
});

describe("nextCellStatus (HAB-03 cyklus kliku, PRD v0.7)", () => {
  const cycle = (
    when: "past" | "today" | "future",
    hasMinimum: boolean,
    weekly = false,
  ) => {
    const seen: (HabitLog["status"] | null)[] = [null];
    for (let i = 0; i < 5; i++)
      seen.push(
        nextCellStatus(seen[seen.length - 1], when, hasMinimum, weekly),
      );
    return seen.slice(0, seen.indexOf(null, 1) + 1);
  };

  it("UX-01: a past day can be a rest day too, illness is not planned", () => {
    expect(cycle("past", true)).toEqual([
      null,
      "done",
      "minimum",
      "rest",
      null,
    ]);
    expect(cycle("past", false)).toEqual([null, "done", "rest", null]);
    expect(cycle("past", true, true)).toEqual([null, "done", "minimum", null]);
  });

  it("today has the same cycle", () => {
    expect(cycle("today", true)).toEqual([
      null,
      "done",
      "minimum",
      "rest",
      null,
    ]);
    expect(cycle("today", false)).toEqual([null, "done", "rest", null]);
  });

  it("future day: only rest ↔ empty", () => {
    expect(cycle("future", true)).toEqual([null, "rest", null]);
  });

  it("weekly_count has no rest", () => {
    expect(cycle("today", true, true)).toEqual([null, "done", "minimum", null]);
    expect(nextCellStatus(null, "future", true, true)).toBeNull();
  });

  it("an old stored rest on a past day goes back to empty", () => {
    expect(nextCellStatus("rest", "past", true)).toBeNull();
    expect(nextCellStatus("missed", "past", true)).toBe("done");
  });
});

describe("statusForValue (CALC-02, called only when a log is written)", () => {
  it.each([
    [10, 10, 1, "done"], // value = target
    [12, 10, 1, "done"],
    [7, 10, 1, "minimum"],
    [1, 10, 1, "minimum"], // value = min
    [5, 10, null, "missed"], // below target and no minimum
    [0, 10, 1, "missed"],
  ] as const)("%d of %d (min %s) → %s", (value, target, min, status) => {
    expect(statusForValue(value, target, min)).toBe(status);
  });
});

describe("statusForValue of an at most habit (HAB-11)", () => {
  it.each([
    [0, 5, "done"],
    [5, 5, "done"],
    [6, 5, "missed"],
  ] as const)("%d with at most %d → %s", (value, target, status) => {
    expect(statusForValue(value, target, null, true)).toBe(status);
  });
});

describe("consistency (CALC-04)", () => {
  const start = "2026-10-16"; // 10 days before TODAY
  it("successes ÷ scheduled days up to yesterday, rest not counted, rounded", () => {
    // 16..25: d d x d r d x d d m  → 7 successes of 9 non-rest days = 78 %
    const logs10 = logs(start, "ddxdrdxddm");
    expect(consistency(daily(start), [], logs10, start, TODAY, TODAY)).toBe(78);
  });

  it("counts today only once it is a success", () => {
    const l = logs(start, "dddddddddd");
    expect(consistency(daily(start), [], l, start, TODAY, TODAY)).toBe(100);
    const withToday = logs(start, "ddddddddxxd"); // 8 of 10 days + today done
    expect(consistency(daily(start), [], withToday, start, TODAY, TODAY)).toBe(
      82, // 9 of 11
    );
  });

  it("is null without any scheduled day (shown as –)", () => {
    expect(consistency(daily(TODAY), [], [], TODAY, TODAY, TODAY)).toBeNull();
  });
});

describe("reachesEstablished (CALC-05, one-way)", () => {
  // n days since start, last 66 days with `misses` scheduled misses
  const habitWith = (daysSinceStart: number, misses: number) => {
    const start = addDays(TODAY, -daysSinceStart);
    const pattern = "d".repeat(daysSinceStart - misses) + "x".repeat(misses);
    return reachesEstablished(daily(start), [], logs(start, pattern), TODAY);
  };

  it("needs 66 days since start", () => {
    expect(habitWith(65, 0)).toBe(false);
    expect(habitWith(66, 0)).toBe(true);
  });

  it("needs consistency ≥ 80 % over the last 66 days", () => {
    // window = TODAY-65 .. TODAY (today pending, not counted): 65 days
    expect(habitWith(70, 13)).toBe(true); // 52 / 65 = 80 %
    expect(habitWith(70, 14)).toBe(false); // 51 / 65 = 78 %
  });
});

describe("establishGap (HAB-05)", () => {
  it("days until 66 days since start, never below 0", () => {
    expect(establishGap(daily(addDays(TODAY, -60)), TODAY)).toBe(6);
    expect(establishGap(daily(addDays(TODAY, -80)), TODAY)).toBe(0);
  });
});

describe("nearestToEstablish (HAB-05 hláška, PRD v0.7 P7)", () => {
  it("picks the building habit with the fewest days left", () => {
    expect(
      nearestToEstablish(
        [
          { ...daily(addDays(TODAY, -40)), name: "Čtení" },
          { ...daily(addDays(TODAY, -60)), name: "Spánek" },
        ],
        TODAY,
      ),
    ).toEqual({ name: "Spánek", gap: 6, weeks: false });
  });

  it("days 0 means only the 80 % consistency is missing", () => {
    expect(
      nearestToEstablish([{ ...daily(addDays(TODAY, -90)), name: "X" }], TODAY),
    ).toEqual({ name: "X", gap: 0, weeks: false });
  });

  it("is null without building habits", () => {
    expect(nearestToEstablish([], TODAY)).toBeNull();
  });
});

describe("weekly_count (X× týdně, PRD v0.7 P6)", () => {
  const weekly = (start_date: string, weekly_target = 3): HabitRule => ({
    frequency: "weekly_count",
    days_mask: null,
    weekly_target,
    start_date,
  });
  // Successes per week: one char per week from `monday`, digit = done days (Mon, Tue, …).
  function weekLogs(monday: string, perWeek: string): HabitLog[] {
    return [...perWeek].flatMap((n, w) =>
      Array.from({ length: Number(n) }, (_, d) => ({
        date: addDays(monday, w * 7 + d),
        status: "done" as const,
        value: null,
      })),
    );
  }
  const START = "2026-09-28"; // Monday; full weeks 09-28 … 10-19, TODAY's week pending

  it.each([
    ["3333", 4, false],
    ["3332", 3, true], // last full week missed: at risk
    ["3322", 0, false], // two missed weeks in a row
    ["33330", 4, false], // current week not done yet: pending
  ])("weeks %s → streak %d, at risk %s", (perWeek, streak, atRisk) => {
    expect(
      habitStreak(weekly(START), [], weekLogs(START, perWeek), TODAY),
    ).toEqual({ streak, atRisk });
  });

  it("the current week counts once it is done", () => {
    // Wednesday of the 5th week, Mon–Wed done
    expect(
      habitStreak(weekly(START), [], weekLogs(START, "33333"), "2026-10-28"),
    ).toEqual({ streak: 5, atRisk: false });
  });

  it("a partial first week counts only when done (P6)", () => {
    const start = "2026-09-30"; // Wednesday
    const logs = weekLogs("2026-10-05", "333");
    expect(habitStreak(weekly(start), [], logs, TODAY)).toEqual({
      streak: 3,
      atRisk: false,
    });
    const doneFirst = [
      ...["2026-09-30", "2026-10-01", "2026-10-02"].map((date) => ({
        date,
        status: "done" as const,
        value: null,
      })),
      ...logs,
    ];
    expect(habitStreak(weekly(start), [], doneFirst, TODAY).streak).toBe(4);
  });

  it("a week with a pause counts only when done (P6)", () => {
    const pause = [{ start_date: "2026-10-14", end_date: "2026-10-16" }];
    // week 10-12 has 1 success and a pause → neither success nor miss
    expect(
      habitStreak(weekly(START), pause, weekLogs(START, "3313"), TODAY),
    ).toEqual({ streak: 3, atRisk: false });
  });

  it("a skipped week next to a miss does not make two misses in a row (P6)", () => {
    // weeks 09-28 ✓, 10-05 ✓, 10-12 paused with 1 success, 10-19 only 1 → missed
    const pause = [{ start_date: "2026-10-14", end_date: "2026-10-16" }];
    expect(
      habitStreak(weekly(START), pause, weekLogs(START, "3311"), TODAY),
    ).toEqual({ streak: 2, atRisk: true });
    // first (partial) week without success, then a missed full week:
    // streak 0, so nothing is at risk
    expect(
      habitStreak(weekly("2026-10-14"), [], weekLogs("2026-10-19", "1"), TODAY),
    ).toEqual({ streak: 0, atRisk: false });
  });

  it("minimum counts toward the weekly target", () => {
    const logs = weekLogs(START, "3333").map((l, i) =>
      i % 3 === 0 ? { ...l, status: "minimum" as const } : l,
    );
    expect(habitStreak(weekly(START), [], logs, TODAY).streak).toBe(4);
  });

  it("weeks across the new year", () => {
    const start = "2026-12-21";
    expect(
      habitStreak(weekly(start), [], weekLogs(start, "333"), "2027-01-11"),
    ).toEqual({ streak: 3, atRisk: false });
  });

  it("every day from start can be logged, none is missed or rest", () => {
    const statuses = dayStatuses(
      weekly("2026-10-20"),
      [],
      [{ date: "2026-10-21", status: "done", value: null }],
      "2026-10-19",
      "2026-10-23",
      TODAY,
    );
    expect([...statuses.values()]).toEqual([
      "unscheduled",
      "pending",
      "done",
      "pending",
      "pending",
    ]);
    expect(isLoggable(weekly("2026-10-20"), [], "2026-10-19", TODAY)).toBe(
      false,
    );
    expect(isLoggable(weekly("2026-10-20"), [], "2026-10-22", TODAY)).toBe(
      true,
    );
    expect(isLoggable(daily("2026-10-20"), [], "2026-10-22", TODAY)).toBe(true);
  });

  it("phase: ≥ 9 full ISO weeks and ≥ 80 % average weekly consistency (CALC-05)", () => {
    const start = "2026-08-17"; // Monday, 10 full weeks before TODAY
    expect(
      reachesEstablished(
        weekly(start, 4),
        [],
        weekLogs(start, "4444444444"),
        TODAY,
      ),
    ).toBe(true);
    // last 9 full weeks: 7 × 4/4 + 1/4 + 0/4 = 7.25 / 9 = 81 % vs 7 / 9 = 78 %
    expect(
      reachesEstablished(
        weekly(start, 4),
        [],
        weekLogs(start, "4444444410"),
        TODAY,
      ),
    ).toBe(true);
    expect(
      reachesEstablished(
        weekly(start, 4),
        [],
        weekLogs(start, "4444444400"),
        TODAY,
      ),
    ).toBe(false);
    const young = "2026-09-07"; // 7 full weeks
    expect(
      reachesEstablished(
        weekly(young, 4),
        [],
        weekLogs(young, "4444444"),
        TODAY,
      ),
    ).toBe(false);
  });

  it("a log on a paused day does not count toward the week", () => {
    // week 10-19: 3 logs, 2 of them on paused days → 1 success, partial → skipped
    const pause = [{ start_date: "2026-10-20", end_date: "2026-10-21" }];
    expect(
      habitStreak(weekly(START), pause, weekLogs(START, "3333"), TODAY),
    ).toEqual({ streak: 3, atRisk: false });
    // without the pause the same logs make the week a success
    expect(
      habitStreak(weekly(START), [], weekLogs(START, "3333"), TODAY).streak,
    ).toBe(4);
  });

  it("8 full weeks are not enough, 9 are (CALC-05)", () => {
    // start Mondays 8 and 9 full weeks before TODAY's week
    expect(
      reachesEstablished(
        weekly("2026-08-31", 4),
        [],
        weekLogs("2026-08-31", "44444444"),
        TODAY,
      ),
    ).toBe(false);
    expect(
      reachesEstablished(
        weekly("2026-08-24", 4),
        [],
        weekLogs("2026-08-24", "444444444"),
        TODAY,
      ),
    ).toBe(true);
  });

  it("future days of a weekly habit can't be logged and show as empty", () => {
    expect(isLoggable(weekly("2026-10-01"), [], "2026-10-27", TODAY)).toBe(
      false,
    );
    expect(
      dayStatuses(weekly("2026-10-01"), [], [], TODAY, "2026-10-27", TODAY).get(
        "2026-10-27",
      ),
    ).toBe("unscheduled");
  });

  it("gap in weeks until 9 full weeks (P7)", () => {
    expect(establishGap(weekly("2026-09-07"), TODAY)).toBe(2);
    expect(establishGap(weekly("2026-08-17"), TODAY)).toBe(0);
  });

  it("nearestToEstablish compares in days, reports weeks for weekly habits", () => {
    expect(
      nearestToEstablish(
        [
          { ...daily(addDays(TODAY, -50)), name: "Čtení" }, // 16 days
          { ...weekly("2026-09-07"), name: "Trénink" }, // 2 weeks = 14 days
        ],
        TODAY,
      ),
    ).toEqual({ name: "Trénink", gap: 2, weeks: true });
  });
});

describe("noSpendLogs (HAB-10, CALC-10, plan F5 F3)", () => {
  const habit = daily("2026-11-01");
  // Manual expenses only: the caller leaves out recurring payments and incomes.
  const spend = [
    "2026-11-01",
    "2026-11-02",
    "2026-11-03",
    "2026-11-04",
    "2026-11-06",
    "2026-11-08",
    "2026-11-09",
    "2026-11-10",
  ];

  it("P10: a past day without an expense is done, today stays pending", () => {
    const result = noSpendLogs(spend, "2026-11-01", "2026-11-12");
    expect(result.map((l) => l.date)).toEqual([
      "2026-11-05",
      "2026-11-07",
      "2026-11-11",
    ]);
    expect(result.every((l) => l.status === "done")).toBe(true);
    const days = dayStatuses(
      habit,
      [],
      result,
      "2026-11-01",
      "2026-11-12",
      "2026-11-12",
    );
    expect(days.get("2026-11-04")).toBe("missed");
    expect(days.get("2026-11-05")).toBe("done");
    expect(days.get("2026-11-12")).toBe("pending");
  });

  it("P11: streak 1, not at risk (9th and 10th missed in a row)", () => {
    const result = noSpendLogs(spend, "2026-11-01", "2026-11-12");
    expect(habitStreak(habit, [], result, "2026-11-12")).toEqual({
      streak: 1,
      atRisk: false,
    });
  });

  it("P10b: across a month boundary", () => {
    const result = noSpendLogs(["2026-10-31"], "2026-10-30", "2026-11-02");
    expect(result.map((l) => l.date)).toEqual(["2026-10-30", "2026-11-01"]);
  });

  it("an expense today does not make today missed yet", () => {
    expect(noSpendLogs(["2026-11-12"], "2026-11-12", "2026-11-12")).toEqual([]);
  });

  it("nothing before the start", () => {
    expect(noSpendLogs([], "2026-11-12", "2026-11-12")).toEqual([]);
  });
});

describe("cellClick (DNE-02, HAB-03, plan F5 P19)", () => {
  const TODAY = "2026-11-12";
  const check: ClickableHabit = {
    ...daily("2026-11-01"),
    type: "check",
    target_value: null,
    min_value: null,
    min_version: "1 minuta",
  };
  const reading: ClickableHabit = {
    ...check,
    type: "count",
    target_value: 10,
    min_value: 1,
    min_version: null,
  };

  function clicks(habit: ClickableHabit, date: string, onToday: boolean) {
    const seen: (string | number | null)[][] = [];
    let current: HabitLog["status"] | null = null;
    for (let i = 0; i < 4; i++) {
      const next = cellClick(habit, current, date, TODAY, onToday);
      seen.push([next.status, next.value]);
      current = next.status;
    }
    return seen;
  }

  it("P19 on Dnes: done → minimum → empty, never rest", () => {
    expect(clicks(check, TODAY, true)).toEqual([
      ["done", null],
      ["minimum", null],
      [null, null],
      ["done", null],
    ]);
  });

  it("P19 on Dnes without a minimum: done → empty", () => {
    expect(clicks({ ...check, min_version: null }, TODAY, true)).toEqual([
      ["done", null],
      [null, null],
      ["done", null],
      [null, null],
    ]);
  });

  it("count: done stores the target, minimum the minimum", () => {
    expect(clicks(reading, TODAY, true).slice(0, 3)).toEqual([
      ["done", 10],
      ["minimum", 1],
      [null, null],
    ]);
  });

  it("the matrix keeps rest today and in the future", () => {
    expect(clicks(check, TODAY, false).map(([s]) => s)).toEqual([
      "done",
      "minimum",
      "rest",
      null,
    ]);
    expect(cellClick(check, null, "2026-11-13", TODAY).status).toBe("rest");
  });
});

describe("weekSuccesses (DNE-02, X× týdně on Dnes)", () => {
  it("counts done and minimum from Monday to Sunday of today's week", () => {
    const logs: HabitLog[] = [
      { date: "2026-11-08", status: "done", value: null }, // Sunday before
      { date: "2026-11-09", status: "done", value: null }, // Monday
      { date: "2026-11-10", status: "minimum", value: null },
      { date: "2026-11-11", status: "missed", value: null },
      { date: "2026-11-12", status: "rest", value: null },
    ];
    expect(weekSuccesses(logs, "2026-11-12")).toBe(2);
  });
});

describe("needsToday (UX-01)", () => {
  const log = (date: string, status: HabitLog["status"]): HabitLog => ({
    date,
    status,
    value: null,
  });
  const weekly: HabitRule = {
    ...daily("2026-10-01"),
    frequency: "weekly_count",
    weekly_target: 2,
  };
  const THURSDAY = "2026-10-29";

  it("an empty scheduled day does, a done, minimum or rest day does not", () => {
    const habit = daily("2026-10-01");
    expect(needsToday(habit, [], [], TODAY)).toBe(true);
    for (const status of ["done", "minimum", "rest"] as const)
      expect(needsToday(habit, [], [log(TODAY, status)], TODAY)).toBe(false);
  });

  it("not on a day off the plan and not while paused", () => {
    const mondays: HabitRule = {
      ...daily("2026-10-01"),
      frequency: "days",
      days_mask: 1,
    };
    expect(needsToday(mondays, [], [], TODAY)).toBe(true);
    expect(needsToday(mondays, [], [], THURSDAY)).toBe(false);
    const paused = [{ start_date: "2026-10-20", end_date: null }];
    expect(needsToday(daily("2026-10-01"), paused, [], TODAY)).toBe(false);
  });

  it("times a week: until the week is met", () => {
    const one = [log(TODAY, "done")];
    expect(needsToday(weekly, [], one, THURSDAY)).toBe(true);
    expect(
      needsToday(weekly, [], [...one, log("2026-10-27", "done")], THURSDAY),
    ).toBe(false);
  });

  it("times a week: today done is enough for today", () => {
    expect(needsToday(weekly, [], [log(TODAY, "done")], TODAY)).toBe(false);
  });
});

describe("a total for the week (HAB-12)", () => {
  // 25 km a week, started on Monday 5 October, today is Monday 26 October
  const run: HabitRule = {
    frequency: "weekly_count",
    days_mask: null,
    weekly_target: 1,
    per_week: 1,
    target_value: 25,
    start_date: "2026-10-05",
  };
  const km = (date: string, value: number): HabitLog => ({
    date,
    status: "missed", // logged while 25 km was still meant for one day
    value,
  });

  it("a week is met by the sum, however it was split and logged", () => {
    const logs = [
      km("2026-10-06", 8.1),
      km("2026-10-08", 8.2),
      km("2026-10-11", 8.7), // exactly 25, and not 24.999…
      km("2026-10-13", 24.9),
    ];
    expect(weekResults(run, [], logs, TODAY)).toEqual([
      { monday: "2026-10-05", successes: 25, judged: "success" },
      { monday: "2026-10-12", successes: 24.9, judged: "missed" },
      { monday: "2026-10-19", successes: 0, judged: "missed" },
      { monday: "2026-10-26", successes: 0, judged: "skip" },
    ]);
  });

  it("a day with a number counts as done, never as missed", () => {
    const logs = [km("2026-10-21", 7.4)];
    const days = dayStatuses(run, [], logs, "2026-10-20", "2026-10-21", TODAY);
    expect([...days.values()]).toEqual(["pending", "done"]);
  });

  it("waits until the week has its total, one entry a day is enough", () => {
    const wednesday = "2026-10-28";
    const some = [km("2026-10-26", 7.4), km("2026-10-27", 10.25)];
    expect(weekAmount(run, some, wednesday)).toBe(17.65);
    // as in Týden: a day that has not come yet does not count
    expect(weekAmount(run, some, "2026-10-26")).toBe(7.4);
    expect(needsToday(run, [], some, wednesday)).toBe(true);
    expect(needsToday(run, [], [...some, km(wednesday, 1)], wednesday)).toBe(
      false,
    );
    expect(needsToday(run, [], [...some, km("2026-10-26", 8)], wednesday)).toBe(
      false,
    );
  });
});
