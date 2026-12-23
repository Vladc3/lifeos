import type { Db } from "./types";

export interface ReviewText {
  went_well: string;
  went_badly: string;
  change_next: string;
}

export interface Review extends ReviewText {
  week_start: string; // Monday, YYYY-MM-DD
}

/** REV-03: newest week first. */
export function listReviews(db: Db): Promise<Review[]> {
  return db.select<Review[]>(
    "SELECT week_start, went_well, went_badly, change_next FROM weekly_reviews ORDER BY week_start DESC",
  );
}

/** REV-01: one per week. An emptied review is deleted (plan F6, G3). */
export async function saveReview(
  db: Db,
  weekStart: string,
  text: ReviewText,
): Promise<void> {
  const values = [text.went_well, text.went_badly, text.change_next].map((v) =>
    v.trim(),
  );
  if (values.every((v) => v === "")) {
    await db.execute("DELETE FROM weekly_reviews WHERE week_start = $1", [
      weekStart,
    ]);
    return;
  }
  await db.execute(
    `INSERT INTO weekly_reviews (week_start, went_well, went_badly, change_next) VALUES ($1, $2, $3, $4)
     ON CONFLICT (week_start) DO UPDATE SET went_well = excluded.went_well,
       went_badly = excluded.went_badly, change_next = excluded.change_next`,
    [weekStart, ...values],
  );
}
