import { useCallback, useEffect, useRef, useState } from "react";
import { listCategories, type Category } from "../../db/categories";
import {
  listHabits,
  listLogs,
  listPauses,
  type Habit,
  type StoredLog,
  type StoredPause,
} from "../../db/habits";
import { generateRecurring } from "../../db/recurring";
import {
  listReviews,
  saveReview,
  type Review,
  type ReviewText,
} from "../../db/reviews";
import { expensesBetween, type ExpenseTotals } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { addDays, formatWeek, weekStart } from "../../lib/dates";
import { formatValue, sumValues } from "../../lib/habitValue";
import { formatMoney } from "../../lib/money";
import { categoryShares } from "../../lib/overview";
import { weekResult } from "../../lib/stats";
import { CategoryShares } from "../finance/MonthOverview";
import { habitRows } from "../habits/habitRows";
import { HabitLabel } from "../CategoryIcon";

const t = ui.review;
const FIELDS = ["went_well", "went_badly", "change_next"] as const;
const EMPTY: ReviewText = { went_well: "", went_badly: "", change_next: "" };
const SAVE_DELAY = 500;

// Writes run one after another: plugin-sql has a pool, so two saves at once
// could land in the wrong order. Module level, so it outlives the screen.
let writes: Promise<unknown> = Promise.resolve();

/** REV-01 to REV-03: the review of a week, its overview and the history. */
export function ReviewScreen(props: {
  db: Db;
  today: string;
  dataVersion: number;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, today } = props;
  const thisWeek = weekStart(today);
  const [week, setWeek] = useState(thisWeek);
  // The texts live here and only this screen writes them, so they are read once.
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unsaved = useRef<Review | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let current = true;
    writes
      .then(() => listReviews(db))
      .then(
        (rows) => current && setReviews(rows),
        () => current && setError(ui.loadError),
      );
    return () => {
      current = false;
    };
  }, [db]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const review = unsaved.current;
    if (!review) return;
    unsaved.current = null;
    writes = writes
      .then(() => saveReview(db, review.week_start, review))
      .then(
        () => setError(null),
        () => {
          // Kept for the next flush, unless something newer waits already.
          unsaved.current ??= review;
          setError(ui.saveError);
        },
      );
  }, [db]);
  // G3: leaving the module (also by Ctrl+1–7) must not lose the last words.
  useEffect(() => flush, [flush]);

  const review = reviews?.find((r) => r.week_start === week);

  function edit(change: Partial<ReviewText>) {
    const next = { ...EMPTY, ...review, ...change, week_start: week };
    setReviews((old) =>
      [...(old ?? []).filter((r) => r.week_start !== week), next].sort(
        (a, b) => (a.week_start < b.week_start ? 1 : -1),
      ),
    );
    unsaved.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }

  function open(monday: string) {
    flush();
    setWeek(monday);
  }

  const history = (reviews ?? []).filter((r) =>
    FIELDS.some((field) => r[field].trim() !== ""),
  );

  return (
    <div className="stagger space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          aria-label={t.previousWeek}
          onClick={() => open(addDays(week, -7))}
        >
          ‹
        </button>
        <h2 className="min-w-56 text-center text-2xl font-semibold">
          {formatWeek(week)}
        </h2>
        <button
          type="button"
          className="btn"
          aria-label={t.nextWeek}
          disabled={week >= thisWeek}
          onClick={() => open(addDays(week, 7))}
        >
          ›
        </button>
        {week !== thisWeek && (
          <button type="button" className="btn" onClick={() => open(thisWeek)}>
            {t.thisWeek}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="panel space-y-4">
          {reviews && (
            <>
              {FIELDS.map((field) => (
                <label key={field} className="block">
                  <span className="label">{t[field]}</span>
                  <textarea
                    rows={4}
                    value={review?.[field] ?? ""}
                    onChange={(event) => edit({ [field]: event.target.value })}
                    onBlur={flush}
                    className="field resize-y"
                  />
                </label>
              ))}
              <p className="text-sm text-text-muted">{t.autosave}</p>
            </>
          )}
        </div>
        <WeekOverview
          db={db}
          week={week}
          today={today}
          dataVersion={props.dataVersion}
          moneyHidden={props.moneyHidden}
        />
      </div>

      {reviews && (
        <section aria-labelledby="review-history" className="space-y-3 pt-4">
          <h2 id="review-history" className="text-xl font-semibold">
            {t.history}
          </h2>
          {history.length === 0 && (
            <p className="text-text-muted">{t.noHistory}</p>
          )}
          {history.length > 0 && (
            <ul className="list">
              {history.map((r) => (
                <li key={r.week_start}>
                  <button
                    type="button"
                    aria-current={r.week_start === week ? "true" : undefined}
                    onClick={() => open(r.week_start)}
                    className="flex w-full flex-wrap gap-x-4 px-5 py-3 text-left transition-colors duration-150 hover:bg-text/4 aria-[current=true]:bg-text/6"
                  >
                    <span className="w-52">{formatWeek(r.week_start)}</span>
                    <span className="min-w-0 flex-1 truncate text-text-muted">
                      {FIELDS.map((field) => r[field].trim())
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

interface WeekData {
  week: string;
  habits: Habit[];
  logs: StoredLog[];
  pauses: StoredPause[];
  expenses: ExpenseTotals;
  categories: Category[];
}

/** REV-02: every habit of the week and its spending by category. */
function WeekOverview(props: {
  db: Db;
  week: string;
  today: string;
  dataVersion: number;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, week, today, dataVersion } = props;
  const [data, setData] = useState<WeekData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    // Payments due today first, or the week would miss them (plan F4, E2).
    const load = async () => {
      await generateRecurring(db, today);
      return Promise.all([
        listHabits(db),
        listLogs(db, today),
        listPauses(db),
        expensesBetween(db, week, addDays(week, 6)),
        listCategories(db),
      ]);
    };
    load().then(
      ([habits, logs, pauses, expenses, categories]) => {
        if (!current) return;
        setData({ week, habits, logs, pauses, expenses, categories });
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [db, week, today, dataVersion]);

  if (failed)
    return (
      <p role="alert" className="text-danger">
        {ui.loadError}
      </p>
    );
  if (data?.week !== week) return null; // never one week under another's title

  const results = habitRows(data).flatMap(({ habit, pauses, logs }) => {
    const result = weekResult(habit, pauses, logs, week, today);
    if (!result) return [];
    const sum = sumValues(logs, week, addDays(week, 6));
    return [{ habit, result, sum }];
  });
  const shares = categoryShares(data.expenses.byCategory, data.categories);

  return (
    <div className="panel space-y-8">
      <section aria-labelledby="week-habits">
        <h3 id="week-habits" className="label mb-2">
          {t.habits}
        </h3>
        {results.length === 0 && (
          <p className="text-text-muted">{t.noHabits}</p>
        )}
        <ul className="space-y-1.5">
          {results.map(({ habit, result, sum }) => (
            <li key={habit.id} className="flex justify-between gap-4">
              <span className="min-w-0 truncate">
                <HabitLabel habit={habit} />
              </span>
              <span className="whitespace-nowrap">
                <span className="text-text-muted">
                  {habit.type !== "check" &&
                    !habit.per_week &&
                    `${formatValue(sum, habit.unit)} · `}
                  {formatValue(result.done, null)}/
                  {formatValue(
                    result.planned,
                    habit.per_week ? habit.unit : null,
                  )}
                </span>{" "}
                · {ui.percent(result.percent)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {!props.moneyHidden && (
        <section aria-labelledby="week-spending">
          <h3 id="week-spending" className="label">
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
