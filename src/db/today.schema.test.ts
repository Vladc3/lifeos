import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

// Plan F5, F1 (E4): at most 3 tasks a day in the DB itself, HAB-10 only once.
let db: Db;
const CONSTRAINT = /constraint failed/;
beforeEach(() => {
  db = createTestDb();
});

const addTask = (date: string, title: string, position: number) =>
  db.execute(
    "INSERT INTO daily_tasks (date, title, position) VALUES ($1, $2, $3)",
    [date, title, position],
  );

const addHabit = (name: string, autoRule: string | null) =>
  db.execute(
    "INSERT INTO habits (name, icon, type, frequency, start_date, auto_rule) VALUES ($1, '🌿', 'check', 'daily', '2026-11-01', $2)",
    [name, autoRule],
  );

describe("daily_tasks constraints (DNE-01, E4)", () => {
  it("accepts a task, not done by default", async () => {
    await addTask("2026-11-12", "Zavolat", 1);
    expect(
      await db.select("SELECT title, done, position FROM daily_tasks"),
    ).toEqual([{ title: "Zavolat", done: 0, position: 1 }]);
  });

  it.each([
    ["position 0", "2026-11-12", "A", 0],
    ["position 4", "2026-11-12", "A", 4],
    ["empty title", "2026-11-12", "", 1],
    ["title over 80", "2026-11-12", "x".repeat(81), 1],
    ["bad date", "12.11.2026", "A", 1],
  ])("rejects %s", async (_label, date, title, position) => {
    await expect(addTask(date, title, position)).rejects.toThrow(CONSTRAINT);
  });

  it("rejects a 4th task: the same position twice on one day", async () => {
    await addTask("2026-11-12", "A", 1);
    await addTask("2026-11-12", "B", 2);
    await addTask("2026-11-12", "C", 3);
    await expect(addTask("2026-11-12", "D", 3)).rejects.toThrow(CONSTRAINT);
    await expect(addTask("2026-11-13", "D", 3)).resolves.toMatchObject({
      rowsAffected: 1,
    });
  });

  it("rejects done other than 0 or 1", async () => {
    await expect(
      db.execute(
        "INSERT INTO daily_tasks (date, title, position, done) VALUES ('2026-11-12', 'A', 1, 2)",
      ),
    ).rejects.toThrow(CONSTRAINT);
  });
});

describe("habits.auto_rule (HAB-10, P16)", () => {
  it("defaults to null for a manual habit", async () => {
    await db.execute(
      "INSERT INTO habits (name, icon, type, frequency, start_date) VALUES ('Čtení', '📖', 'check', 'daily', '2026-11-01')",
    );
    expect(await db.select("SELECT auto_rule FROM habits")).toEqual([
      { auto_rule: null },
    ]);
  });

  it("accepts one no_spend habit and rejects a second", async () => {
    await addHabit("Den bez utrácení", "no_spend");
    await expect(addHabit("Znovu", "no_spend")).rejects.toThrow(CONSTRAINT);
  });

  it("rejects an unknown rule", async () => {
    await expect(addHabit("X", "magic")).rejects.toThrow(CONSTRAINT);
  });
});
