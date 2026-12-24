import { beforeEach, describe, expect, it } from "vitest";
import { occursOn, type EventInput } from "../lib/planner";
import {
  changeOneDay,
  createEvent,
  deleteEvent,
  listEvents,
  skipDay,
  updateEvent,
} from "./events";
import { isUsed } from "./onboarding";
import { createTestDb, must } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const lecture: EventInput = {
  title: "Lecture",
  date: "2026-01-05",
  start: "09:00",
  end: "10:30",
  repeat: "weekly",
  until: null,
};
const all = () => listEvents(db, "2026-01-01", "2026-12-31");
const only = async () => must((await all())[0]);
const mondays = ["2026-01-05", "2026-01-12", "2026-01-19"];

describe("events (KAL-04)", () => {
  it("creates, changes and deletes", async () => {
    await createEvent(db, { ...lecture, repeat: null });
    const event = await only();
    expect(event).toEqual({ ...lecture, repeat: null, id: 1, skips: "" });
    await updateEvent(db, event, event.date, {
      ...lecture,
      repeat: null,
      date: "2026-01-06",
      start: null,
      end: null,
    });
    expect(await only()).toMatchObject({ date: "2026-01-06", start: null });
    await deleteEvent(db, event.id);
    expect(await all()).toEqual([]);
  });

  it("lists only what can be in the range", async () => {
    await createEvent(db, { ...lecture, repeat: null });
    await createEvent(db, { ...lecture, title: "Ended", until: "2026-01-31" });
    await createEvent(db, { ...lecture, title: "Runs" });
    await createEvent(db, { ...lecture, title: "Later", date: "2026-04-01" });
    const march = await listEvents(db, "2026-03-01", "2026-03-31");
    expect(march.map((e) => e.title)).toEqual(["Runs"]);
  });

  it("one day of a series can be taken out, twice is the same", async () => {
    await createEvent(db, lecture);
    await skipDay(db, 1, "2026-01-12");
    await skipDay(db, 1, "2026-01-12");
    const event = await only();
    expect(event.skips).toBe("2026-01-12,");
    expect(mondays.filter((d) => occursOn(event, d))).toEqual([
      "2026-01-05",
      "2026-01-19",
    ]);
  });

  it("one day of a series can be changed, the others stay", async () => {
    await createEvent(db, lecture);
    await changeOneDay(db, await only(), "2026-01-12", {
      ...lecture,
      date: "2026-01-13",
      start: "14:00",
      end: null,
    });
    const events = await all();
    const on = (date: string) =>
      events.filter((e) => occursOn(e, date)).map((e) => e.start);
    expect([...mondays, "2026-01-13", "2026-01-20"].map(on)).toEqual([
      ["09:00"],
      [],
      ["09:00"],
      ["14:00"],
      [],
    ]);
  });

  it("all days of a series move together", async () => {
    await createEvent(db, lecture);
    await skipDay(db, 1, "2026-01-12");
    await updateEvent(db, await only(), "2026-01-19", {
      ...lecture,
      date: "2026-01-20",
    });
    expect(await only()).toMatchObject({
      date: "2026-01-06",
      skips: "2026-01-13,",
    });
  });

  it.each([
    ["an empty title", { title: "" }],
    ["a day that does not exist", { date: "2026-02-30" }],
    ["a time that does not exist", { start: "25:00", end: null }],
    ["an end without a start", { start: null }],
    ["an end before the start", { end: "08:00" }],
    ["an end of nothing repeating", { repeat: null, until: "2026-02-01" }],
  ])("the database refuses %s", async (_, change) => {
    await expect(createEvent(db, { ...lecture, ...change })).rejects.toThrow();
  });

  it("a DB with an event is a used one, no wizard over it (ONB-01)", async () => {
    expect(await isUsed(db)).toBe(false);
    await createEvent(db, lecture);
    expect(await isUsed(db)).toBe(true);
  });
});
