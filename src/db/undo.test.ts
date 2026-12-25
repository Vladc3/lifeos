import { beforeEach, expect, it } from "vitest";
import type { EventInput } from "../lib/planner";
import {
  addTask,
  deleteTask,
  listTasks,
  setTaskDone,
  updateTask,
} from "./dailyTasks";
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
import { createTestDb, must } from "./testDb";
import type { Db } from "./types";
import { undoableEvent, undoableTask } from "./undo";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});
const yoga: EventInput = {
  title: "Yoga",
  date: "2026-01-05",
  start: "09:00",
  end: null,
  repeat: "weekly",
  until: null,
  remind: 10,
};
const all = () => listEvents(db, "2026-01-01", "2026-12-31");
const moved = { ...yoga, date: "2026-01-13" };

it.each([
  ["a change", (e) => updateEvent(db, e, "2026-01-12", moved)],
  ["one moved day", (e) => changeOneDay(db, e, "2026-01-12", moved)],
  ["this day and later", (e) => changeFollowing(db, e, "2026-01-12", moved)],
  ["one deleted day", (e) => skipDay(db, e.id, "2026-01-12")],
  ["deleted from a day on", (e) => deleteFollowing(db, e, "2026-01-12")],
  ["a deletion", (e) => deleteEvent(db, e.id)],
] satisfies [
  string,
  (e: Awaited<ReturnType<typeof all>>[0]) => Promise<void>,
][])(
  "%s can be taken back, what was added since stays (SYS-07)",
  async (_, action) => {
    await createEvent(db, yoga);
    const before = await all();
    const undo = await undoableEvent(db, must(before[0]), () =>
      action(must(before[0])),
    );
    expect(await all()).not.toEqual(before);
    await createEvent(db, { ...yoga, title: "Added since" });
    await undo();
    const after = await all();
    expect(after.filter((e) => e.title === "Yoga")).toEqual(before);
    expect(after).toHaveLength(2);
  },
);

it("a deleted or moved task comes back as it was", async () => {
  await addTask(db, "2026-01-05", "Essay");
  await setTaskDone(db, 1, true);
  const before = await listTasks(db, "2026-01-05");
  const task = must(before[0]);
  const back = await undoableTask(db, task, () => deleteTask(db, 1));
  expect(await listTasks(db, "2026-01-05")).toEqual([]);
  expect(await back()).toBe("ok");
  expect(await listTasks(db, "2026-01-05")).toEqual(before);

  const home = await undoableTask(db, task, () =>
    updateTask(db, 1, { title: "Other", date: "2026-01-06" }),
  );
  expect(await home()).toBe("ok");
  expect(await listTasks(db, "2026-01-05")).toEqual(before);
});

it("a task does not come back to a day that is full by now", async () => {
  await addTask(db, "2026-01-05", "Essay");
  const task = must((await listTasks(db, "2026-01-05"))[0]);
  const back = await undoableTask(db, task, () => deleteTask(db, task.id));
  for (const title of ["A", "B", "C"]) await addTask(db, "2026-01-05", title);
  expect(await back()).toBe("full");
  expect(await listTasks(db, "2026-01-05")).toHaveLength(3);
});
