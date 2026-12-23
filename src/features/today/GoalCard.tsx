import { useEffect, useState } from "react";
import {
  goalSpending,
  listGoals,
  type Goal,
  type GoalSpending,
} from "../../db/goals";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { monthOf, shiftMonth } from "../../lib/dates";
import { topGoal } from "../../lib/goals";
import { goalView, ProgressRing } from "../goals/GoalsScreen";
import { GoalLabel } from "../CategoryIcon";

const t = ui.today;

interface Data {
  goal: Goal | undefined;
  spending: GoalSpending;
  last: GoalSpending;
}

/** DNE-05 (plan F13): the top goal, shown exactly as on Cíle (goalView). */
export function GoalCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onOpenGoals: () => void;
}) {
  const { db, today, dataVersion } = props;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const month = monthOf(today);
    Promise.all([
      listGoals(db, month),
      goalSpending(db, month),
      goalSpending(db, shiftMonth(month, -1)),
    ]).then(
      ([goals, spending, last]) =>
        current && setData({ goal: topGoal(goals), spending, last }),
      () => current && setError(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  const view = data?.goal && goalView(data.goal, data, today);

  return (
    <section aria-labelledby="goal-heading" className="panel">
      <h2 id="goal-heading" className="label">
        {t.topGoal}
      </h2>
      {data?.goal && view && (
        <div className="mt-3 flex items-center gap-5">
          <ProgressRing
            percent={view.percent}
            over={view.over}
            className="size-20"
          >
            <span className="text-lg font-semibold">
              {ui.percent(view.percent)}
            </span>
          </ProgressRing>
          <div>
            <div className="text-lg font-semibold">
              <GoalLabel goal={data.goal} />
            </div>
            <p className="text-sm text-text-muted">{view.summary}</p>
            {view.status && <p className="text-sm">{view.status}</p>}
          </div>
        </div>
      )}
      {data && !data.goal && (
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <p className="text-text-muted">{t.noGoal}</p>
          <button type="button" className="btn" onClick={props.onOpenGoals}>
            {t.addGoal}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
