import { describe, expect, it } from "vitest";
import type { PlannedEvent } from "./planner";
import { dueEvents, habitDue, reminderContent } from "./reminders";

const event = (change: Partial<PlannedEvent> = {}): PlannedEvent => ({
  id: 1,
  title: "Dentist",
  date: "2026-01-05",
  start: "09:00",
  end: "10:00",
  repeat: null,
  until: null,
  skips: "",
  remind: 10,
  ...change,
});
const due = (now: string, last: string, e = event()) =>
  dueEvents(now, last, [e]).map((d) => d.on);

describe("dueEvents (KAL-06)", () => {
  it("comes once, that long before the start", () => {
    expect(due("2026-01-05 08:49", "2026-01-05 08:48")).toEqual([]);
    expect(due("2026-01-05 08:50", "2026-01-05 08:49")).toEqual(["2026-01-05"]);
    expect(due("2026-01-05 08:51", "2026-01-05 08:50")).toEqual([]);
  });
  it("none is asked for, none comes", () => {
    const e = event({ remind: null });
    expect(due("2026-01-05 09:00", "2026-01-05 08:00", e)).toEqual([]);
  });
  it("after a sleep the missed one still comes, but not once it has started", () => {
    expect(due("2026-01-05 08:58", "2026-01-04 22:00")).toEqual(["2026-01-05"]);
    expect(due("2026-01-05 09:30", "2026-01-04 22:00")).toEqual([]);
  });
  it("a day before, also over the end of a month", () => {
    const e = event({ date: "2026-02-01", remind: 1440 });
    expect(due("2026-01-31 09:00", "2026-01-31 08:59", e)).toEqual([
      "2026-02-01",
    ]);
  });
  it("shortly after midnight it comes the evening before", () => {
    const e = event({ start: "00:05", end: null });
    expect(due("2026-01-04 23:55", "2026-01-04 23:54", e)).toEqual([
      "2026-01-05",
    ]);
  });
  it("an all-day one at nine, late in the day as well", () => {
    const e = event({ start: null, end: null, remind: 0 });
    expect(due("2026-01-05 08:59", "2026-01-05 08:58", e)).toEqual([]);
    expect(due("2026-01-05 09:00", "2026-01-05 08:59", e)).toHaveLength(1);
    expect(due("2026-01-05 18:00", "2026-01-04 22:00", e)).toHaveLength(1);
  });
  it("only the days of a series it is really on", () => {
    const e = event({ repeat: "weekly", skips: "2026-01-12," });
    expect(due("2026-01-12 08:50", "2026-01-12 08:49", e)).toEqual([]);
    expect(due("2026-01-19 08:50", "2026-01-19 08:49", e)).toEqual([
      "2026-01-19",
    ]);
  });
});

it("a habit comes at its time and never later (HAB-13)", () => {
  const on = (now: string, last: string) => habitDue(now, last, "18:00");
  expect(on("2026-01-05 17:59", "2026-01-05 17:58")).toBe(false);
  expect(on("2026-01-05 18:00", "2026-01-05 17:59")).toBe(true);
  expect(on("2026-01-05 18:01", "2026-01-05 18:00")).toBe(false);
  expect(on("2026-01-05 19:00", "2026-01-05 12:00")).toBe(false);
  expect(habitDue("2026-01-05 18:00", "2026-01-05 17:59", null)).toBe(false);
});

describe("reminderContent", () => {
  it("says what and when", () => {
    const text = (today: string) =>
      reminderContent(event(), "2026-01-05", today, false);
    expect(text("2026-01-05")).toEqual({
      title: "Dentist",
      body: "09:00–10:00",
    });
    expect(text("2026-01-04").body).toBe("Zítra 09:00–10:00");
  });
  it("a locked app shows no data (NFR-06)", () => {
    const { title, body } = reminderContent(
      event(),
      "2026-01-05",
      "2026-01-05",
      true,
    );
    expect(title + body).not.toMatch(/Dentist|09:00/);
  });
});
