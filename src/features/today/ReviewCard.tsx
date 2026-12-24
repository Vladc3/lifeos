import { useEffect, useState } from "react";
import { listReviews } from "../../db/reviews";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { planForWeek, reviewDue } from "../../lib/stats";

const t = ui.review;

/** REV-01: on Sunday Dnes offers the look back; other days show what it decided. */
export function ReviewCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onOpenReview: () => void;
}) {
  const { db, today, dataVersion } = props;
  const [due, setDue] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    listReviews(db).then(
      (reviews) => {
        if (!current) return;
        setPlan(planForWeek(today, reviews));
        setDue(
          reviewDue(
            today,
            reviews.map((r) => r.week_start),
          ),
        );
      },
      () => undefined, // only an invitation; the Review module reports errors
    );
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  if (!due)
    return (
      plan && (
        <p className="text-text-muted">
          {t.thisWeekPlan} <span className="text-text">{plan}</span>
        </p>
      )
    );
  return (
    <section
      aria-labelledby="review-due"
      className="panel flex flex-wrap items-center gap-4"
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
