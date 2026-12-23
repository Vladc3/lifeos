import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { listAccounts, type Account } from "../../db/accounts";
import { loadDailyLimit, type DailyLimitData } from "../../db/dailyLimit";
import {
  addDeposit,
  archiveGoal,
  deleteDeposit,
  goalSpending,
  listDeposits,
  listGoals,
  pauseGoal,
  reorderGoals,
  resumeGoal,
  type Goal,
  type GoalSpending,
} from "../../db/goals";
import { listInvestments, type Investment } from "../../db/investments";
import { generateRecurring } from "../../db/recurring";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { accountOptions } from "../../lib/accounts";
import { formatDate, monthOf, shiftMonth } from "../../lib/dates";
import {
  goalPlan,
  goalsThatDontFit,
  isOverdue,
  limitProgress,
  limitResult,
  monthlyContribution,
  moveInOrder,
  noSpendDays,
} from "../../lib/goals";
import { formatMoney } from "../../lib/money";
import { DepositDialog } from "./DepositDialog";
import { FinanceOverview } from "./FinanceOverview";
import { GoalDialog } from "./GoalDialog";
import { InvestmentsSection } from "./InvestmentsSection";
import { GoalLabel } from "../CategoryIcon";
import {
  deleteGoal,
  listArchivedGoals,
  restoreGoal,
  type Archived,
} from "../../db/remove";
import { DeleteButton } from "../DeleteButton";
import { ArchivedList } from "./ArchivedList";

const t = ui.goals;

interface Data {
  goals: Goal[];
  accounts: Account[];
  spending: GoalSpending; // this month
  last: GoalSpending; // last month, for the finished result
  investments: Investment[];
  archived: Archived[];
  limit: DailyLimitData | null | undefined; // null = no budget, undefined = failed
}

export function ProgressRing({
  percent,
  over,
  className = "size-12",
  children,
}: {
  percent: number;
  over: boolean;
  className?: string;
  children?: ReactNode; // what stands in the middle
}) {
  const circumference = 2 * Math.PI * 21;
  return (
    <span className={`relative grid shrink-0 place-items-center ${className}`}>
      <svg
        viewBox="0 0 48 48"
        role="img"
        aria-label={t.progress(percent)}
        className="absolute inset-0"
      >
        <circle
          cx="24"
          cy="24"
          r="21"
          fill="none"
          strokeWidth="4"
          className="stroke-border"
        />
        {percent > 0 && (
          <circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            style={
              {
                "--empty": circumference,
                "--value": circumference * (1 - Math.min(100, percent) / 100),
              } as CSSProperties
            }
            transform="rotate(-90 24 24)"
            className={`ring ${over ? "stroke-danger" : "stroke-success"}`}
          />
        )}
      </svg>
      {children}
    </span>
  );
}

/** What a card shows, by goal type (CALC-08, CALC-09, CALC-10). */
export function goalView(
  goal: Goal,
  data: { spending: GoalSpending; last: GoalSpending },
  today: string,
) {
  const month = monthOf(today);
  const lastMonth = shiftMonth(month, -1);
  const target = goal.target_amount ?? 0;
  // ponytail: created_at is UTC, a goal from just after midnight on the 1st can
  // show one extra last-month line. A label only, no money depends on it.
  const started = monthOf(goal.created_at) <= lastMonth;

  if (goal.type === "limit") {
    const category = goal.category_id ?? 0;
    const spent = data.spending.byCategory[category] ?? 0;
    const result = limitResult(
      data.last.byCategory[category] ?? 0,
      target,
      lastMonth,
      today,
    );
    return {
      percent: limitProgress(spent, target),
      over: spent > target,
      summary: ui.finance.spentOf(formatMoney(spent), formatMoney(target)),
      status: started && result !== "open" ? t.lastMonth[result] : null,
    };
  }

  if (goal.type === "no_spend") {
    const goalDays = goal.target_days ?? 1;
    const days = noSpendDays(data.spending.spendDates, month, today);
    const lastDays = noSpendDays(data.last.spendDates, lastMonth, today);
    return {
      percent: Math.floor((days / goalDays) * 100),
      over: false,
      summary: t.noSpendCount(days, goalDays),
      status: started
        ? t.lastMonth[lastDays >= goalDays ? "met" : "missed"]
        : null,
    };
  }

  const total = goal.saved + goal.deposited;
  const deadline = goal.deadline ?? today;
  return {
    percent: Math.floor((total / target) * 100),
    over: false,
    summary: `${ui.finance.spentOf(formatMoney(total), formatMoney(target))} · ${t.until(formatDate(deadline))}`,
    status: goal.achieved_at
      ? t.achieved
      : goal.paused_at
        ? t.paused
        : t.contribution(
            formatMoney(
              monthlyContribution(target, goal.saved, deadline, today),
            ),
          ),
  };
}

/** FIN-06 to FIN-08: goals by priority, with what does not fit this month. */
export function GoalsScreen(props: {
  db: Db;
  today: string;
  dataVersion: number;
}) {
  const { db, today, dataVersion } = props;
  const [data, setData] = useState<Data | null>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [depositing, setDepositing] = useState<Goal | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // why a goal stays archived

  useEffect(() => {
    let current = true;
    async function load() {
      // E2: same order as Finance, so the limit sees new payments.
      const generated = await generateRecurring(db, today).then(
        () => true,
        (cause: unknown) => {
          console.error(cause); // the message below cannot say why
          return false;
        },
      );
      const month = monthOf(today);
      const [goals, spending, last, investments, archived, accounts, limit] =
        await Promise.all([
          listGoals(db, month),
          goalSpending(db, month),
          goalSpending(db, shiftMonth(month, -1)),
          listInvestments(db, month),
          listArchivedGoals(db),
          listAccounts(db, today),
          generated ? loadDailyLimit(db, today) : undefined,
        ]);
      if (!current) return;
      setError(generated ? null : ui.recurring.generateError);
      setData({
        goals,
        spending,
        last,
        investments,
        archived,
        accounts,
        limit,
      });
    }
    load().catch(() => current && setError(ui.loadError));
    return () => {
      current = false;
    };
  }, [db, today, dataVersion, version]);

  const reload = () => setVersion((v) => v + 1);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch {
      setError(ui.saveError);
    } finally {
      reload();
    }
  }

  async function restore(id: number) {
    setError(null);
    try {
      if ((await restoreGoal(db, id)) === "category")
        setNotice(ui.remove.goalCategory);
      else setNotice(null);
    } catch {
      setError(ui.saveError);
    }
    reload();
  }

  const goals = data?.goals ?? [];

  // The new order shows at once: a second quick click must start from it.
  function move(id: number, to: number) {
    const next = moveInOrder(
      goals.map((g) => g.id),
      id,
      to,
    );
    setData(
      (d) =>
        d && {
          ...d,
          goals: [...d.goals].sort(
            (a, b) => next.indexOf(a.id) - next.indexOf(b.id),
          ),
        },
    );
    void run(() => reorderGoals(db, next));
  }

  // FIN-08: nothing to compare with until a budget is set.
  const dontFit = data?.limit
    ? goalsThatDontFit(
        goals.map((g) => ({
          id: g.id,
          remaining: goalPlan(g, today) - g.deposited,
        })),
        data.limit.freeForGoals,
      )
    : [];

  function card(goal: Goal, index: number, shown: Data) {
    const view = goalView(goal, shown, today);
    const overdue =
      goal.deadline !== null &&
      !goal.achieved_at &&
      isOverdue(goal.deadline, today);
    return (
      <li
        key={goal.id}
        draggable
        onDragStart={(event) => {
          // WebKit starts a drag only with data set.
          event.dataTransfer.setData("text/plain", String(goal.id));
          setDragged(goal.id);
        }}
        onDragEnd={() => setDragged(null)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (dragged !== null) move(dragged, index);
          setDragged(null);
        }}
        className="row flex flex-wrap items-center gap-4 px-5 py-4"
      >
        <ProgressRing percent={view.percent} over={view.over} />
        {/* basis: when the buttons don't fit beside a readable text, they wrap */}
        <div className="min-w-0 flex-1 basis-64">
          <div className="font-semibold">
            <GoalLabel goal={goal} />
          </div>
          <p className="text-sm text-text-muted">{view.summary}</p>
          {view.status && <p className="text-sm">{view.status}</p>}
          {overdue && <p className="text-sm text-warning">{t.overdue}</p>}
          {dontFit.includes(goal.id) && (
            <p className="text-sm text-warning">{t.dontFit}</p>
          )}
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <span className="quiet flex flex-wrap gap-1">
            <button
              type="button"
              className="btn btn-ghost px-2 py-0"
              aria-label={t.moveUp(goal.name)}
              aria-disabled={index === 0}
              onClick={() => move(goal.id, index - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn-ghost px-2 py-0"
              aria-label={t.moveDown(goal.name)}
              aria-disabled={index === goals.length - 1}
              onClick={() => move(goal.id, index + 1)}
            >
              ↓
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setEditing(goal)}
            >
              {overdue ? t.extend : t.edit}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                void run(() =>
                  goal.paused_at
                    ? resumeGoal(db, goal.id)
                    : pauseGoal(db, goal.id, today),
                )
              }
            >
              {goal.paused_at ? t.resume : t.pause}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void run(() => archiveGoal(db, goal.id, today))}
            >
              {t.archive}
            </button>
            <DeleteButton
              name={goal.name}
              warning={ui.remove.goal}
              onDelete={() => run(() => deleteGoal(db, goal.id))}
            />
          </span>
          {goal.type === "saving" && (
            <button
              type="button"
              className="btn"
              onClick={() => setDepositing(goal)}
            >
              {t.deposit}
            </button>
          )}
        </span>
      </li>
    );
  }

  return (
    <div className="stagger space-y-4">
      {data && (
        <FinanceOverview
          goals={goals}
          investments={data.investments}
          spending={data.spending}
          budget={data.limit?.budget ?? 0}
        />
      )}
      <div className="flex justify-end">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing("new")}
        >
          {t.add}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {data && goals.length === 0 && (
        <p className="text-text-muted">{t.empty}</p>
      )}
      {data && goals.length > 0 && (
        <ul className="list">
          {goals.map((goal, index) => card(goal, index, data))}
        </ul>
      )}
      {notice && (
        <p role="alert" className="text-danger">
          {notice}
        </p>
      )}
      <ArchivedList
        title={ui.remove.archivedGoals}
        fallback="🎯"
        items={data?.archived ?? []}
        warning={ui.remove.goal}
        onRestore={(id) => void restore(id)}
        onDelete={(id) => run(() => deleteGoal(db, id))}
      />
      <InvestmentsSection
        db={db}
        today={today}
        dataVersion={dataVersion}
        onChanged={reload}
      />
      {depositing && (
        <DepositDialog
          key={depositing.id}
          title={depositing.name}
          today={today}
          load={() => listDeposits(db, depositing.id)}
          stays
          accounts={accountOptions(data?.accounts ?? [])}
          onAdd={(deposit, accountId) =>
            addDeposit(db, depositing.id, deposit, today, accountId)
          }
          onDelete={(id) => deleteDeposit(db, id, depositing.id, today)}
          onChanged={reload}
          onClose={() => setDepositing(null)}
        />
      )}
      {editing && (
        <GoalDialog
          key={editing === "new" ? "new" : `edit-${editing.id}`}
          db={db}
          today={today}
          goal={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
          onChanged={reload}
        />
      )}
    </div>
  );
}
