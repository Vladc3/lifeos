import { beforeEach, describe, expect, it } from "vitest";
import { getEntry, journalDue, listEntries, saveEntry } from "./journal";
import { shouldOnboard } from "./onboarding";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const entry = (text: string, mood: number | null = null) => ({
  text,
  mood,
  energy: null,
});

describe("DEN-01 the entry of a day", () => {
  it("is saved, overwritten and read back; a day has one", async () => {
    await saveEntry(db, "2026-12-23", {
      text: " Fajn den ",
      mood: 4,
      energy: 2,
    });
    await saveEntry(db, "2026-12-23", entry("Lepší den", 5));
    expect(await listEntries(db)).toEqual([
      { date: "2026-12-23", text: "Lepší den", mood: 5, energy: null },
    ]);
    expect(await getEntry(db, "2026-12-23")).toEqual({
      date: "2026-12-23",
      ...entry("Lepší den", 5),
    });
    expect(await getEntry(db, "2026-12-22")).toBeNull();
  });

  it("mood alone is an entry, an emptied one is deleted", async () => {
    await saveEntry(db, "2026-12-23", entry("", 3));
    expect(await listEntries(db)).toHaveLength(1);
    await saveEntry(db, "2026-12-23", entry("  \n "));
    expect(await listEntries(db)).toEqual([]);
  });

  it("lists the newest day first", async () => {
    for (const date of ["2026-12-20", "2026-12-23", "2025-12-31"])
      await saveEntry(db, date, entry(date));
    expect((await listEntries(db)).map((e) => e.date)).toEqual([
      "2026-12-23",
      "2026-12-20",
      "2025-12-31",
    ]);
  });

  it("the DB refuses a wrong day and a mood outside 1–5", async () => {
    await expect(saveEntry(db, "2026-02-30", entry("x"))).rejects.toThrow();
    await expect(saveEntry(db, "2026-12-23", entry("x", 6))).rejects.toThrow();
    await expect(saveEntry(db, "2026-12-23", entry("x", 0))).rejects.toThrow();
  });

  it("ONB-01: a DB with an entry is a used one", async () => {
    await saveEntry(db, "2026-12-23", entry("x"));
    expect(await shouldOnboard(db)).toBe(false);
  });
});

describe("journalDue (CALC-12): only for who writes", () => {
  it("never asks before the first entry", async () => {
    expect(await journalDue(db, "2026-12-23")).toBe(false);
  });

  it("asks when today is missing, not once it is written", async () => {
    await saveEntry(db, "2026-12-22", entry("včera"));
    expect(await journalDue(db, "2026-12-23")).toBe(true);
    await saveEntry(db, "2026-12-23", entry("dnes"));
    expect(await journalDue(db, "2026-12-23")).toBe(false);
  });
});
