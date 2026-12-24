import { useEffect, useState } from "react";
import { listCategories, type Category } from "../../db/categories";
import { listTasks, type DailyTask } from "../../db/dailyTasks";
import {
  listHabits,
  listLogs,
  listPauses,
  type Habit,
  type StoredLog,
  type StoredPause,
} from "../../db/habits";
import { generateRecurring } from "../../db/recurring";
import { expensesBetween, type ExpenseTotals } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { dayHabits } from "../../lib/journal";
import { formatMoney } from "../../lib/money";
import { categoryShares } from "../../lib/overview";
import { EventList, useCalendarDay } from "../calendar";
import { CategoryShares } from "../finance/MonthOverview";
import { cellLook } from "../habits/cellLook";
import { habitRows } from "../habits/habitRows";
import { HabitLabel } from "../CategoryIcon";

const t = ui.journal;

interface DayData {
  date: string;
  tasks: DailyTask[];
  habits: Habit[];
  logs: StoredLog[];
  pauses: StoredPause[];
  expenses: ExpenseTotals;
  categories: Category[];
}

/** DEN-02: the day's tasks, habits and spending, read from their own tables. */
export function DayOverview(props: {
  db: Db;
  date: string;
  today: string;
  dataVersion: number;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, date, today, dataVersion } = props;
  const [data, setData] = useState<DayData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    const load = async (): Promise<DayData> => {
      await generateRecurring(db, today); // payments due today (plan F4, E2)
      const [tasks, habits, logs, pauses, expenses, categories] =
        await Promise.all([
          listTasks(db, date),
          listHabits(db),
          listLogs(db, today),
          listPauses(db),
          expensesBetween(db, date, date, false),
          listCategories(db),
        ]);
      return { date, tasks, habits, logs, pauses, expenses, categories };
    };
    load().then(
      (day) => {
        if (!current) return;
        setData(day);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [db, date, today, dataVersion]);

  const calendar = useCalendarDay(date, dataVersion);

  if (failed)
    return (
      <p role="alert" className="text-danger">
        {ui.loadError}
      </p>
    );
  if (data?.date !== date) return null; // never one day under another's title

  const habits = dayHabits(habitRows(data), date, today);
  const shares = categoryShares(data.expenses.byCategory, data.categories);

  return (
    <div className="panel grid gap-x-8 gap-y-6 xl:grid-cols-2">
      <div className="space-y-6">
        {calendar && calendar.events.length > 0 && (
          <section aria-labelledby="day-calendar">
            <h3 id="day-calendar" className="label mb-2">
              {ui.calendar.heading}
            </h3>
            <EventList events={calendar.events} />
          </section>
        )}
        <section aria-labelledby="day-tasks">
          <h3 id="day-tasks" className="label mb-2">
            {t.tasks}
          </h3>
          {data.tasks.length === 0 && (
            <p className="text-text-muted">{t.noTasks}</p>
          )}
          <ul className="space-y-1.5">
            {data.tasks.map((task) => (
              <li key={task.id} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">{task.title}</span>
                <span
                  className={`whitespace-nowrap ${task.done ? "text-success" : "text-text-muted"}`}
                >
                  {task.done ? t.taskDone : t.taskUndone}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="day-habits">
          <h3 id="day-habits" className="label mb-2">
            {t.habits}
          </h3>
          {habits.length === 0 && (
            <p className="text-text-muted">{t.noHabits}</p>
          )}
          <ul className="space-y-1.5">
            {habits.map(({ habit, status }) => (
              <li key={habit.id} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">
                  <HabitLabel habit={habit} />
                </span>
                <span className="flex items-center gap-2 whitespace-nowrap text-text-muted">
                  {ui.habits.status[status]}
                  <span
                    aria-hidden
                    className={`grid size-5 place-items-center rounded-sm text-xs ${cellLook[status].className}`}
                  >
                    {cellLook[status].symbol}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {!props.moneyHidden && (
        <section aria-labelledby="day-spending">
          <h3 id="day-spending" className="label">
            {t.spending}
          </h3>
          {shares.length === 0 ? (
            <p className="mt-2 text-text-muted">{t.noSpending}</p>
          ) : (
            <>
              <p className="mb-3 text-3xl font-semibold">
                {formatMoney(data.expenses.total)}
              </p>
              <CategoryShares shares={shares} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
