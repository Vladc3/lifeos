import { useEffect, useState, type CSSProperties } from "react";
import { loadDailyLimit, type DailyLimitData } from "../../db/dailyLimit";
import { generateRecurring } from "../../db/recurring";
import { spentByDay } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { budgetSplit } from "../../lib/dailyLimit";
import { addDays, formatDay, isoWeekday } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { AnimatedMoney } from "../AnimatedMoney";

const t = ui.finance;

/**
 * DNE-03, FIN-10, CALC-07 (moved from Finance, plan E5). Generating recurring
 * payments first makes Dnes, the start screen, fulfil FIN-05 "at launch".
 */
export function DailyLimitCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onOpenSettings: () => void;
}) {
  const { db, today, dataVersion } = props;
  // null = no budget; undefined = still loading
  const [limit, setLimit] = useState<DailyLimitData | null | undefined>();
  const [week, setWeek] = useState<{ date: string; spent: number }[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    async function load() {
      // CALC-11 first, so the limit sees the new payments (plan F4, E2).
      const generated = await generateRecurring(db, today).then(
        () => true,
        (cause: unknown) => {
          console.error(cause); // the message below cannot say why
          return false;
        },
      );
      if (!generated) {
        if (current) setError(ui.recurring.generateError);
        return;
      }
      const dates = [6, 5, 4, 3, 2, 1, 0].map((back) => addDays(today, -back));
      const [value, spent] = await Promise.all([
        loadDailyLimit(db, today),
        spentByDay(db, addDays(today, -6), today),
      ]);
      if (!current) return;
      setLimit(value);
      setWeek(dates.map((date) => ({ date, spent: spent[date] ?? 0 })));
      setError(null);
    }
    load().catch(() => current && setError(ui.loadError));
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  return (
    <section
      aria-labelledby="daily-limit-heading"
      // The height is held while loading, so the cards below don't jump.
      className={`panel p-6 md:col-span-2 ${limit === undefined && !error ? "min-h-70" : ""}`}
    >
      <h2 id="daily-limit-heading" className="label">
        {t.canSpendToday}
      </h2>
      {error && (
        <p role="alert" className="mt-1 text-danger">
          {error}
        </p>
      )}
      {limit ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
            <div>
              <p
                className={`text-6xl font-semibold tracking-tighter whitespace-nowrap ${limit.shown < 0 ? "text-danger" : ""}`}
              >
                <AnimatedMoney value={limit.shown} />
              </p>
              <p className="mt-2 text-text-muted">
                {t.spentTodayNote(formatMoney(limit.spentToday))}
              </p>
            </div>
            <LastDays days={week} />
          </div>
          <MonthSplit limit={limit} />
          <details className="mt-3 text-sm text-text-muted">
            <summary className="w-fit cursor-pointer rounded-md transition-colors duration-150 hover:text-text">
              {t.howComputed}
            </summary>
            <p className="mt-2">
              {t.limitFormula(
                formatMoney(limit.budget),
                formatMoney(limit.spentBefore),
                formatMoney(limit.reserved),
                limit.daysLeft,
              )}
              {" = "}
              {formatMoney(limit.allowance)}
              {limit.spentToday > 0 &&
                ` · ${t.spentTodayNote(formatMoney(limit.spentToday))}`}
            </p>
          </details>
        </>
      ) : (
        limit === null && (
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <p className="text-text-muted">{t.noBudget}</p>
            <button
              type="button"
              className="btn"
              onClick={props.onOpenSettings}
            >
              {t.setBudget}
            </button>
          </div>
        )
      )}
    </section>
  );
}

/** Where the month's budget is: spent, reserved (CALC-07 P) and free. */
function MonthSplit({ limit }: { limit: DailyLimitData }) {
  const spent = limit.spentBefore + limit.spentToday;
  const split = budgetSplit(limit.budget, spent, limit.reserved);
  const parts = [
    ["spent", spent, "bg-text"],
    ["reserved", limit.reserved, "bg-text/40"],
    ["free", split.free, "bg-text/12"],
  ] as const;
  return (
    <div className="mt-7">
      <div
        aria-hidden
        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-text/12"
      >
        <div
          className="bar bg-text"
          style={{ "--value": `${split.spent}%` } as CSSProperties}
        />
        <div
          className="bar bg-text/40"
          style={{ "--value": `${split.reserved}%` } as CSSProperties}
        />
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">
        {parts.map(([key, amount, dot]) => (
          <div key={key} className="flex items-center gap-2">
            <span aria-hidden className={`size-2 rounded-full ${dot}`} />
            <dt className="text-text-muted">{t.split[key]}</dt>
            <dd className={amount < 0 ? "text-danger" : ""}>
              {formatMoney(amount)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Spending of the last 7 days, today last and brightest. */
function LastDays({ days }: { days: { date: string; spent: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.spent));
  const total = days.reduce((sum, d) => sum + d.spent, 0);
  return (
    <div>
      <p className="label mb-2">{t.lastDays}</p>
      <div
        role="img"
        aria-label={t.lastDaysTotal(formatMoney(total))}
        className="flex gap-2"
      >
        {days.map(({ date, spent }, i) => (
          <div
            key={date}
            title={`${formatDay(date)}: ${formatMoney(spent)}`}
            className="w-7 text-center text-xs text-text-muted"
          >
            <div className="flex h-16 items-end">
              <div
                className={`column min-h-0.5 w-full rounded-sm ${i === days.length - 1 ? "bg-text" : "bg-text/30"}`}
                style={
                  { "--value": `${(spent / max) * 100}%` } as CSSProperties
                }
              />
            </div>
            <span
              className={`mt-1.5 block ${i === days.length - 1 ? "text-text" : ""}`}
            >
              {ui.habits.weekdays[isoWeekday(date) - 1]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
