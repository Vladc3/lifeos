import { Fragment, useEffect, useState, type ReactNode } from "react";
import { getSetting } from "../../db/settings";
import type { Transaction } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { formatDay } from "../../lib/dates";
import {
  DEFAULT_LAYOUT,
  parseLayout,
  type CardId,
  type CardPlace,
} from "../../lib/todayLayout";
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
  onOpenCalendar: () => void;
}

/** Dnes (PRD kap. 3, DNE-01 až DNE-06): the start screen, a grid of cards. */
export function TodayScreen(props: Props) {
  const { db, today, dataVersion } = props;
  const [layout, setLayout] = useState<CardPlace[] | null>(null);
  useEffect(() => {
    getSetting(db, "today_cards").then(
      (saved) => setLayout(parseLayout(saved)),
      () => setLayout(DEFAULT_LAYOUT),
    );
  }, [db]);
  if (!layout) return null; // one short read, the cards must not jump

  const cards: Record<CardId, ReactNode> = {
    habits: <HabitsCard db={db} today={today} dataVersion={dataVersion} />,
    // DEN-01. No dataVersion: a reload must not touch text being typed.
    journal: (
      <section aria-labelledby="journal-heading" className="panel">
        <h2 id="journal-heading" className="label mb-3">
          {ui.journal.question}
        </h2>
        <JournalEditor key={today} db={db} date={today} rows={3} />
      </section>
    ),
    calendar: (
      <CalendarCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onOpen={props.onOpenCalendar}
      />
    ),
    tasks: <TasksCard db={db} today={today} dataVersion={dataVersion} />,
    money: (
      <MoneyCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onNewExpense={props.onNewExpense}
        onOpenFinance={props.onOpenFinance}
        onEdit={props.onEdit}
      />
    ),
    goal: (
      <GoalCard
        db={db}
        today={today}
        dataVersion={dataVersion}
        onOpenGoals={props.onOpenGoals}
      />
    ),
  };
  const shown = layout.filter(
    (c) =>
      c.shown && !(props.moneyHidden && (c.id === "money" || c.id === "goal")),
  );
  const columns = [false, true]
    .map((side) => shown.filter((c) => c.side === side))
    .filter((column) => column.length > 0);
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
      <div
        className={`grid gap-4 ${columns.length > 1 ? "md:grid-cols-2" : ""}`}
      >
        {columns.map((column) => (
          <div key={column[0].id} className="stagger flex flex-col gap-4">
            {column.map(({ id }) => (
              <Fragment key={id}>{cards[id]}</Fragment>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
