import { beforeEach, describe, expect, it } from "vitest";
import { listReviews, saveReview } from "./reviews";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});
const text = (went_well: string, went_badly = "", change_next = "") => ({
  went_well,
  went_badly,
  change_next,
});

describe("weekly reviews (REV-01, REV-03)", () => {
  it("one per week: saving again overwrites, newest week first", async () => {
    await saveReview(db, "2026-11-02", text("staré"));
    await saveReview(db, "2026-11-09", text("nové"));
    await saveReview(db, "2026-11-02", text(" lepší ", "spánek", "dřív spát"));
    expect(await listReviews(db)).toEqual([
      { week_start: "2026-11-09", ...text("nové") },
      { week_start: "2026-11-02", ...text("lepší", "spánek", "dřív spát") },
    ]);
  });

  it("an emptied review is no review (G3)", async () => {
    await saveReview(db, "2026-11-02", text("a"));
    await saveReview(db, "2026-11-02", text("  ", "\n"));
    expect(await listReviews(db)).toEqual([]);
  });

  it("the DB takes only Mondays", async () => {
    await expect(saveReview(db, "2026-11-03", text("a"))).rejects.toThrow(
      /constraint failed/,
    );
    await expect(saveReview(db, "2.11.2026", text("a"))).rejects.toThrow(
      /constraint failed/,
    );
  });
});
