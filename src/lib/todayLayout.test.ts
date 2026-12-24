import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, moveCard, parseLayout } from "./todayLayout";

const ids = (layout: typeof DEFAULT_LAYOUT, side: boolean) =>
  layout.filter((c) => c.side === side).map((c) => c.id);

describe("parseLayout (NAS-02)", () => {
  it("nothing saved or a broken value is the default", () => {
    for (const saved of [null, "", "{", "5", "null", '{"a":1}'])
      expect(parseLayout(saved)).toEqual(DEFAULT_LAYOUT);
  });

  it("reads back what was saved", () => {
    const layout = moveCard(DEFAULT_LAYOUT, "money", -1).map((c) => ({
      ...c,
      shown: c.id !== "goal",
    }));
    expect(parseLayout(JSON.stringify(layout))).toEqual(layout);
  });

  it("drops unknown and repeated cards and adds the ones from a newer version", () => {
    const saved = [
      { id: "money", side: false, shown: true },
      { id: "money", side: true, shown: false },
      { id: "horoscope", side: true, shown: true },
    ];
    const layout = parseLayout(JSON.stringify(saved));
    expect(layout).toHaveLength(DEFAULT_LAYOUT.length);
    expect(ids(layout, false)).toEqual(["money", "habits", "journal"]);
    expect(ids(layout, true)).toEqual(["calendar", "tasks", "goal"]);
  });
});

describe("moveCard (NAS-02)", () => {
  it("swaps with its neighbour in the column", () => {
    expect(ids(moveCard(DEFAULT_LAYOUT, "tasks", -1), true)).toEqual([
      "tasks",
      "calendar",
      "money",
      "goal",
    ]);
  });

  it("goes on to the other column at the edge", () => {
    const up = moveCard(DEFAULT_LAYOUT, "calendar", -1);
    expect(ids(up, false)).toEqual(["habits", "journal", "calendar"]);
    expect(moveCard(up, "calendar", 1)).toEqual(DEFAULT_LAYOUT);
  });

  it("stops at both ends", () => {
    expect(moveCard(DEFAULT_LAYOUT, "habits", -1)).toEqual(DEFAULT_LAYOUT);
    expect(moveCard(DEFAULT_LAYOUT, "goal", 1)).toEqual(DEFAULT_LAYOUT);
  });

  it("can fill a column that got empty", () => {
    let layout = moveCard(DEFAULT_LAYOUT, "journal", 1);
    layout = moveCard(layout, "habits", 1);
    expect(ids(layout, false)).toEqual([]);
    expect(ids(moveCard(layout, "habits", -1), false)).toEqual(["habits"]);
  });
});
