import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { formatDay } from "../../lib/dates";
import { DailyLimitCard } from "./DailyLimitCard";
import { GoalCard } from "./GoalCard";
import { HabitsCard } from "./HabitsCard";
import { ReviewCard } from "./ReviewCard";
import { TasksCard } from "./TasksCard";

interface Props {
  db: Db;
  today: string;
  dataVersion: number; // bumped after every save and on focus, so cards reload
  onNewExpense: () => void;
  onOpenSettings: () => void;
  onOpenGoals: () => void;
  onOpenReview: () => void;
}

/** Dnes (PRD kap. 3, DNE-01 až DNE-06): the start screen, a grid of cards. */
export function TodayScreen(props: Props) {
  const { db, today, dataVersion } = props;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-3xl font-semibold tracking-tight">
            {cs.modules.today}
          </h1>
          <p className="text-lg text-text-muted">{formatDay(today)}</p>
        </div>
        {/* DNE-06: opens FIN-01, the same dialog as Ctrl+N. */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={props.onNewExpense}
        >
          {cs.today.newExpense}
        </button>
      </div>
      <ReviewCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onOpenReview={props.onOpenReview}
      />
      {/* The limit is the one thing to see first, so it gets the whole row. */}
      <div className="stagger grid gap-4 md:grid-cols-2">
        <DailyLimitCard
          db={db}
          today={today}
          dataVersion={dataVersion}
          onOpenSettings={props.onOpenSettings}
        />
        <HabitsCard db={db} today={today} dataVersion={dataVersion} />
        <div className="stagger flex flex-col gap-4">
          <TasksCard db={db} today={today} dataVersion={dataVersion} />
          <GoalCard
            db={db}
            today={today}
            dataVersion={dataVersion}
            onOpenGoals={props.onOpenGoals}
          />
        </div>
      </div>
    </div>
  );
}
