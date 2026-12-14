import { useEffect, useState } from "react";
import { loadDailyLimit, type DailyLimitData } from "../../db/dailyLimit";
import { generateRecurring } from "../../db/recurring";
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { formatMoney } from "../../lib/money";

const t = cs.finance;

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
        if (current) setError(cs.recurring.generateError);
        return;
      }
      const value = await loadDailyLimit(db, today);
      if (!current) return;
      setLimit(value);
      setError(null);
    }
    load().catch(() => current && setError(cs.loadError));
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  return (
    <section
      aria-labelledby="daily-limit-heading"
      className="rounded-md border border-border bg-surface p-4"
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
          <p
            className={`text-4xl font-semibold ${limit.shown < 0 ? "text-danger" : ""}`}
          >
            {formatMoney(limit.shown)}
          </p>
          <p className="mt-1 text-sm text-text-muted">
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
