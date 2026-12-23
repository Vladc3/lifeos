import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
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
    <div className="max-w-5xl space-y-4">
      {/* DNE-06: opens FIN-01, the same dialog as Ctrl+N. */}
      <button
        type="button"
        className="btn btn-primary"
        onClick={props.onNewExpense}
      >
        {cs.today.newExpense}
      </button>
      <ReviewCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onOpenReview={props.onOpenReview}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <DailyLimitCard
          db={db}
          today={today}
          dataVersion={dataVersion}
          onOpenSettings={props.onOpenSettings}
        />
        <GoalCard
          db={db}
          today={today}
          dataVersion={dataVersion}
          onOpenGoals={props.onOpenGoals}
        />
        <TasksCard db={db} today={today} dataVersion={dataVersion} />
        <HabitsCard db={db} today={today} dataVersion={dataVersion} />
      </div>
    </div>
  );
}
