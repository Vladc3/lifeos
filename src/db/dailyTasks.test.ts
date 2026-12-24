import { beforeEach, describe, expect, it } from "vitest";
import {
  addTask,
  carryOver,
  deleteTask,
  listTasks,
  listUndone,
  setTaskDone,
} from "./dailyTasks";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const TODAY = "2026-11-12";
const YESTERDAY = "2026-11-11";
const put = (date: string, title: string, position: number, done = 0) =>
  db.execute(
    "INSERT INTO daily_tasks (date, title, position, done) VALUES ($1, $2, $3, $4)",
    [date, title, position, done],
  );
const titles = async (date: string) =>
  (await listTasks(db, date)).map((t) => `${t.position}:${t.title}`);

describe("addTask (DNE-01, F2)", () => {
  it("adds up to 3 tasks in order", async () => {
    expect(await addTask(db, TODAY, "A")).toBe("ok");
    expect(await addTask(db, TODAY, "B")).toBe("ok");
    expect(await addTask(db, TODAY, "C")).toBe("ok");
    expect(await titles(TODAY)).toEqual(["1:A", "2:B", "3:C"]);
  });

  it("P12: a 4th task is refused and nothing is inserted", async () => {
    for (const t of ["A", "B", "C"]) await addTask(db, TODAY, t);
    expect(await addTask(db, TODAY, "D")).toBe("full");
    expect(await titles(TODAY)).toEqual(["1:A", "2:B", "3:C"]);
  });

  it("P13: takes the smallest free position", async () => {
    await put(TODAY, "A", 1);
    await put(TODAY, "C", 3);
    await addTask(db, TODAY, "B");
    expect(await titles(TODAY)).toEqual(["1:A", "2:B", "3:C"]);
  });

  it("days are independent", async () => {
    for (const t of ["A", "B", "C"]) await addTask(db, YESTERDAY, t);
    expect(await addTask(db, TODAY, "D")).toBe("ok");
  });
});

describe("setTaskDone, deleteTask", () => {
  it("ticks, unticks and deletes", async () => {
    await addTask(db, TODAY, "A");
    const [task] = await listTasks(db, TODAY);
    await setTaskDone(db, task.id, true);
    expect((await listTasks(db, TODAY))[0].done).toBe(1);
    await setTaskDone(db, task.id, false);
    expect((await listTasks(db, TODAY))[0].done).toBe(0);
    await deleteTask(db, task.id);
    expect(await listTasks(db, TODAY)).toEqual([]);
  });
});

describe("carryOver (DNE-01, F12)", () => {
  it("P14: moves as many undone tasks as fit, in their order", async () => {
    await put(YESTERDAY, "Y1", 1);
    await put(YESTERDAY, "Y2", 2);
    await put(YESTERDAY, "Y3", 3);
    await put(TODAY, "T", 1);
    expect(await listUndone(db, TODAY)).toHaveLength(3);
    expect(await carryOver(db, TODAY)).toBe(2);
    expect(await titles(TODAY)).toEqual(["1:T", "2:Y1", "3:Y2"]);
    expect(await titles(YESTERDAY)).toEqual(["3:Y3"]);
    expect(await listUndone(db, TODAY)).toHaveLength(1);
  });

  it("P14b: gaps on both days, done tasks stay", async () => {
    await put(YESTERDAY, "Y1", 1);
    await put(YESTERDAY, "Hotový", 2, 1);
    await put(YESTERDAY, "Y3", 3);
    await put(TODAY, "T", 2);
    expect(await carryOver(db, TODAY)).toBe(2);
    expect(await titles(TODAY)).toEqual(["1:Y1", "2:T", "3:Y3"]);
    expect(await titles(YESTERDAY)).toEqual(["2:Hotový"]);
  });

  it("UX-01: an unfinished task does not vanish after a day, for two weeks", async () => {
    await put("2026-10-28", "Too old", 1);
    await put("2026-10-29", "Two weeks", 1);
    await put(YESTERDAY, "Yesterday", 1);
    await put("2026-11-13", "Tomorrow", 1);
    expect((await listUndone(db, TODAY)).map((t) => t.title)).toEqual([
      "Two weeks",
      "Yesterday",
    ]);
    expect(await carryOver(db, TODAY)).toBe(2);
    expect(await titles(TODAY)).toEqual(["1:Two weeks", "2:Yesterday"]);
  });

  it("works across a month boundary", async () => {
    await put("2026-10-31", "Y", 1);
    expect(await carryOver(db, "2026-11-01")).toBe(1);
    expect(await titles("2026-11-01")).toEqual(["1:Y"]);
  });
});
