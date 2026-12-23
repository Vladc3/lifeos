import { expect, it } from "vitest";
import { groupByDay, matchesSearch } from "./entries";

it("FIN-02: groups by day, newest first, and keeps the order inside a day", () => {
  const rows = [
    { date: "2026-12-01", n: 1 },
    { date: "2026-12-23", n: 2 },
    { date: "2026-12-01", n: 3 },
  ];
  expect(groupByDay(rows)).toEqual([
    { date: "2026-12-23", rows: [rows[1]] },
    { date: "2026-12-01", rows: [rows[0], rows[2]] },
  ]);
});

it("FIN-02: the search ignores case, accents and empty texts", () => {
  expect(matchesSearch("KAVA", ["Jídlo venku", "ranní káva"])).toBe(true);
  expect(matchesSearch("  ", [null])).toBe(true);
  expect(matchesSearch("pivo", ["Jídlo", null, undefined])).toBe(false);
});
