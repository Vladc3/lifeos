import { describe, expect, it } from "vitest";
import type { Frequency, HabitLog, Pause } from "./habits";
import { dayHabits } from "./journal";

const TODAY = "2026-12-23"; // Wednesday
const row = (
  frequency: Frequency,
  logs: HabitLog[] = [],
  more: { days_mask?: number; pauses?: Pause[] } = {},
) => ({
  habit: {
    frequency,
    days_mask: more.days_mask ?? null,
    weekly_target: frequency === "weekly_count" ? 3 : null,
    start_date: "2026-12-01",
  },
  pauses: more.pauses ?? [],
  logs,
});
const statuses = (rows: ReturnType<typeof row>[], date: string) =>
  dayHabits(rows, date, TODAY).map((r) => r.status);

describe("dayHabits (DEN-02): what the habits looked like on a day", () => {
  it("logged, missed and still waiting", () => {
    const logs: HabitLog[] = [
      { date: "2026-12-22", status: "minimum", value: null },
    ];
    expect(statuses([row("daily", logs)], "2026-12-22")).toEqual(["minimum"]);
    expect(statuses([row("daily", logs)], "2026-12-21")).toEqual(["missed"]);
    expect(statuses([row("daily", logs)], TODAY)).toEqual(["pending"]);
  });

  it("leaves out a habit not planned that day or not started yet", () => {
    const monday = row("days", [], { days_mask: 1 });
    expect(statuses([monday], "2026-12-22")).toEqual([]);
    expect(statuses([monday], "2026-12-21")).toEqual(["missed"]);
    expect(statuses([row("daily")], "2026-11-30")).toEqual([]);
  });

  it("X times a week: a past day without a log is no miss, so it is left out", () => {
    const logs: HabitLog[] = [
      { date: "2026-12-22", status: "done", value: null },
    ];
    expect(statuses([row("weekly_count", logs)], "2026-12-22")).toEqual([
      "done",
    ]);
    expect(statuses([row("weekly_count", logs)], "2026-12-21")).toEqual([]);
    expect(statuses([row("weekly_count", logs)], TODAY)).toEqual(["pending"]);
  });

  it("a paused or archived habit (HAB-02: archiving is a pause) is left out", () => {
    const logs: HabitLog[] = [
      { date: "2026-12-10", status: "done", value: null },
    ];
    const archived = row("daily", logs, {
      pauses: [{ start_date: "2026-12-15", end_date: null }],
    });
    expect(statuses([archived], "2026-12-10")).toEqual(["done"]);
    expect(statuses([archived], "2026-12-22")).toEqual([]);
  });
});
