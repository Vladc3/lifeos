import { useEffect, useState } from "react";
import { listReviews } from "../../db/reviews";
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { reviewDue } from "../../lib/stats";

const t = cs.review;

/** REV-01: on Sunday Dnes offers the review, until it is written. */
export function ReviewCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onOpenReview: () => void;
}) {
  const { db, today, dataVersion } = props;
  const [due, setDue] = useState(false);

  useEffect(() => {
    let current = true;
    listReviews(db).then(
      (reviews) =>
        current &&
        setDue(
          reviewDue(
            today,
            reviews.map((r) => r.week_start),
          ),
        ),
      () => undefined, // only an invitation; the Review module reports errors
    );
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  if (!due) return null;
  return (
    <section
      aria-labelledby="review-due"
      className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface p-4"
    >
      <div className="flex-1">
        <h2 id="review-due" className="font-semibold">
          {t.dueTitle}
        </h2>
        <p className="text-sm text-text-muted">{t.dueText}</p>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={props.onOpenReview}
      >
        {t.open}
      </button>
    </section>
  );
}
