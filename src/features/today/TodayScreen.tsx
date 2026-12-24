import type { Transaction } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { formatDay } from "../../lib/dates";
import { CalendarCard } from "../calendar";
import { JournalEditor } from "../journal/JournalEditor";
import { MoneyCard } from "./MoneyCard";
import { GoalCard } from "./GoalCard";
import { HabitsCard } from "./HabitsCard";
import { ReviewCard } from "./ReviewCard";
import { TasksCard } from "./TasksCard";

interface Props {
  db: Db;
  today: string;
  dataVersion: number; // bumped after every save and on focus, so cards reload
  moneyHidden: boolean; // FIN-16
  onNewExpense: () => void;
  onOpenFinance: () => void;
  onEdit: (transaction: Transaction) => void; // FIN-17
  onOpenGoals: () => void;
  onOpenReview: () => void;
}

/** Dnes (PRD kap. 3, DNE-01 až DNE-06): the start screen, a grid of cards. */
export function TodayScreen(props: Props) {
  const { db, today, dataVersion } = props;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {ui.modules.today}
        </h1>
        <p className="text-lg text-text-muted">{formatDay(today)}</p>
      </div>
      <ReviewCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onOpenReview={props.onOpenReview}
      />
      {/* The day first: habits, diary, events, tasks. Money is one card of them. */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="stagger flex flex-col gap-4">
          <HabitsCard db={db} today={today} dataVersion={dataVersion} />
          {/* DEN-01. No dataVersion: a reload must not touch text being typed. */}
          <section aria-labelledby="journal-heading" className="panel">
            <h2 id="journal-heading" className="label mb-3">
              {ui.journal.question}
            </h2>
            <JournalEditor key={today} db={db} date={today} rows={3} />
          </section>
        </div>
        <div className="stagger flex flex-col gap-4">
          <CalendarCard today={today} dataVersion={dataVersion} />
          <TasksCard db={db} today={today} dataVersion={dataVersion} />
          {!props.moneyHidden && (
            <>
              <MoneyCard
                db={db}
                today={today}
                dataVersion={dataVersion}
                onNewExpense={props.onNewExpense}
                onOpenFinance={props.onOpenFinance}
                onEdit={props.onEdit}
              />
              <GoalCard
                db={db}
                today={today}
                dataVersion={dataVersion}
                onOpenGoals={props.onOpenGoals}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
