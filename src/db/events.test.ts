import { beforeEach, describe, expect, it } from "vitest";
import { occursOn, type EventInput } from "../lib/planner";
import {
  changeFollowing,
  changeOneDay,
  createEvent,
  deleteEvent,
  deleteFollowing,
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
  remind: null,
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

  const shown = async (dates: string[]) => {
    const events = await all();
    return dates.map((d) =>
      events.filter((e) => occursOn(e, d)).map((e) => e.start),
    );
  };

  it("this day and later change, the days before stay as they were", async () => {
    await createEvent(db, lecture);
    await changeFollowing(db, await only(), "2026-01-12", {
      ...lecture,
      date: "2026-01-12",
      start: "08:00",
    });
    expect(await shown(mondays)).toEqual([["09:00"], ["08:00"], ["08:00"]]);
  });

  it("from the first day it is the whole series, nothing is left behind", async () => {
    await createEvent(db, lecture);
    await changeFollowing(db, await only(), lecture.date, {
      ...lecture,
      start: "08:00",
    });
    expect(await all()).toHaveLength(1);
    expect(await shown(mondays)).toEqual([["08:00"], ["08:00"], ["08:00"]]);
  });

  it("deletes this day and later, or everything from the first one", async () => {
    await createEvent(db, lecture);
    await deleteFollowing(db, await only(), "2026-01-12");
    expect(await shown(mondays)).toEqual([["09:00"], [], []]);
    await deleteFollowing(db, await only(), lecture.date);
    expect(await all()).toEqual([]);
  });

  it("a night shift before the range is listed, its end is in it", async () => {
    await createEvent(db, {
      ...lecture,
      repeat: null,
      date: "2026-02-28",
      start: "22:00",
      end: "06:00",
    });
    expect(await listEvents(db, "2026-03-01", "2026-03-31")).toHaveLength(1);
  });

  it("migration 0019 keeps the events", async () => {
    const old = createTestDb(18);
    // By hand: the code of today knows columns this version does not have.
    await old.execute(
      `INSERT INTO events (title, date, start_time, end_time, repeat, skips)
       VALUES ('Lecture', '2026-01-05', '09:00', '10:30', 'weekly', '2026-01-12,')`,
    );
    old.migrate();
    expect(await listEvents(old, "2026-01-01", "2026-12-31")).toEqual([
      { ...lecture, id: 1, skips: "2026-01-12," },
    ]);
    await deleteEvent(old, 1);
    await createEvent(old, lecture);
    const [next] = await listEvents(old, "2026-01-01", "2026-12-31");
    expect(next.id).toBe(2); // an id is never used again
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
    ["an end at the start", { end: "09:00" }],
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
