import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatDate,
  formatDay,
  formatWeek,
  isoWeekday,
  formatMonth,
  monthOf,
  shiftMonth,
  todayLocal,
  weekStart,
  isValidDate,
} from "./dates";

describe("todayLocal (CLAUDE.md: YYYY-MM-DD v lokálním čase)", () => {
  let originalTz: string | undefined;
  beforeEach(() => {
    originalTz = process.env.TZ;
    process.env.TZ = "Europe/Prague";
  });
  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it("returns the local day just after midnight, where toISOString is still yesterday", () => {
    const now = new Date("2026-10-25T23:30:00Z"); // 00:30 CET on 26 Oct
    expect(now.toISOString().slice(0, 10)).toBe("2026-10-25");
    expect(todayLocal(now)).toBe("2026-10-26");
  });

  it("pads month and day", () => {
    expect(todayLocal(new Date(2026, 0, 5, 12))).toBe("2026-01-05");
  });
});

describe("months", () => {
  it("monthOf takes YYYY-MM from a date", () => {
    expect(monthOf("2026-10-26")).toBe("2026-10");
  });

  it.each([
    ["2026-10", 1, "2026-11"],
    ["2026-12", 1, "2027-01"],
    ["2027-01", -1, "2026-12"],
    ["2026-10", -10, "2025-12"],
    ["2026-10", 0, "2026-10"],
  ])("shiftMonth(%s, %d) → %s", (month, delta, expected) => {
    expect(shiftMonth(month, delta)).toBe(expected);
  });
});

describe("Czech formatting (NFR-09: Intl cs-CZ)", () => {
  it("formatMonth names the month", () => {
    expect(formatMonth("2026-10")).toBe("říjen 2026");
  });

  it("formatWeek runs from Monday to Sunday, also over a year", () => {
    expect(formatWeek("2026-11-09")).toBe("9. 11. – 15. 11. 2026");
    expect(formatWeek("2026-12-28")).toBe("28. 12. – 3. 1. 2027");
  });

  it("formatDate is day. month. year", () => {
    expect(formatDate("2026-10-05")).toBe("5. 10. 2026");
  });
});

describe("day arithmetic (F3, CALC-01; via UTC, so no DST shift)", () => {
  it.each([
    ["2026-10-24", 1, "2026-10-25"],
    ["2026-10-25", 1, "2026-10-26"], // DST ends in Prague
    ["2026-12-31", 1, "2027-01-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2026-10-26", -66, "2026-08-21"],
  ])("addDays(%s, %d) → %s", (date, n, expected) => {
    expect(addDays(date, n)).toBe(expected);
  });

  it.each([
    ["2026-10-26", 1], // Monday
    ["2026-10-29", 4],
    ["2026-11-01", 7], // Sunday
  ])("isoWeekday(%s) → %d", (date, day) => {
    expect(isoWeekday(date)).toBe(day);
  });

  it.each([
    ["2026-10-26", "2026-10-26"],
    ["2026-11-01", "2026-10-26"],
    ["2027-01-01", "2026-12-28"], // week across the new year
  ])("weekStart(%s) → %s (Monday)", (date, monday) => {
    expect(weekStart(date)).toBe(monday);
  });
});

describe("daysBetween", () => {
  it.each([
    ["2026-10-26", "2026-10-26", 0],
    ["2026-10-25", "2026-10-26", 1], // across the DST change
    ["2026-08-21", "2026-10-26", 66],
    ["2026-12-31", "2027-01-01", 1],
  ])("%s → %s = %d", (from, to, days) => {
    expect(daysBetween(from, to)).toBe(days);
  });
});

describe("formatDay", () => {
  it("weekday and day without the year", () => {
    expect(formatDay("2026-12-23")).toBe("středa 23. prosince");
  });
});

it("UX-01: a year typed only halfway is not a date", () => {
  expect(isValidDate("0009-12-24")).toBe(false);
  expect(isValidDate("0202-12-24")).toBe(false);
  expect(isValidDate("2000-01-01")).toBe(true);
});
