import { useEffect, useState } from "react";
import { listCategories, type Category } from "../../db/categories";
import { generateRecurring } from "../../db/recurring";
import { getSetting } from "../../db/settings";
import {
  deleteTransaction,
  listTransactions,
  monthExpenses,
  type ExpenseTotals,
  type Transaction,
} from "../../db/transactions";
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { formatDate, formatMonth, monthOf, shiftMonth } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { CategoryLabel } from "../CategoryIcon";
import { BudgetBar } from "./BudgetBar";
import { MonthOverview } from "./MonthOverview";

interface Props {
  db: Db;
  today: string;
  dataVersion: number; // bumped after every save, so the screen reloads
  onNew: () => void;
  onEdit: (transaction: Transaction) => void;
  onChanged: () => void;
  onOpenSettings: () => void;
}

interface Data {
  month: string; // what was loaded, so another month's numbers are never shown
  categories: Category[];
  transactions: Transaction[];
  monthRows: Transaction[]; // FIN-09 ignores the category filter
  expenses: ExpenseTotals;
  budget: number; // settings.monthly_budget in haléře, 0 = not set
}

const t = cs.finance;

export function FinanceScreen(props: Props) {
  const { db, dataVersion, today } = props;
  const [month, setMonth] = useState(() => monthOf(props.today));
  const [filter, setFilter] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<Data | null>(null);
  const data = loaded?.month === month ? loaded : null;
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  useEffect(() => {
    let current = true; // ignore answers for a month the user already left
    async function load() {
      // CALC-11 first, so the reads see the new payments. If it fails, the rest still shows.
      const generated = await generateRecurring(db, today).then(
        () => true,
        (cause: unknown) => {
          console.error(cause); // the message below cannot say why
          return false;
        },
      );
      const [categories, transactions, monthRows, expenses, budget] =
        await Promise.all([
          listCategories(db),
          listTransactions(db, month, filter),
          listTransactions(db, month),
          monthExpenses(db, month),
          getSetting(db, "monthly_budget"),
        ]);
      if (!current) return;
      setError(generated ? null : cs.recurring.generateError);
      setLoaded({
        month,
        categories,
        transactions,
        monthRows,
        expenses,
        budget: Number(budget) || 0,
      });
    }
    load().catch(() => current && setError(cs.loadError));
    return () => {
      current = false;
    };
  }, [db, month, filter, dataVersion, today]);

  async function remove(id: number) {
    try {
      await deleteTransaction(db, id);
      setConfirming(null);
      props.onChanged();
    } catch {
      setError(cs.saveError);
    }
  }

  const byId = new Map(data?.categories.map((c) => [c.id, c]));
  const limited =
    data?.categories.filter(
      (c) => c.kind === "expense" && c.monthly_budget > 0 && !c.archived_at,
    ) ?? [];

  return (
    <div className="stagger space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          aria-label={t.previousMonth}
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
        >
          ‹
        </button>
        <h2 className="min-w-40 text-center text-2xl font-semibold">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className="btn"
          aria-label={t.nextMonth}
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
        >
          ›
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto"
          onClick={props.onNew}
        >
          {t.newTransaction}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {data && (
        <section
          aria-labelledby="budget-heading"
          className="panel grid gap-x-10 gap-y-5 lg:grid-cols-2"
        >
          <div className="space-y-4">
            <h3 id="budget-heading" className="text-lg font-semibold">
              {t.budget}
            </h3>
            <p className="text-4xl font-semibold tracking-tight">
              {formatMoney(data.expenses.total)}
            </p>
            {data.budget > 0 ? (
              <BudgetBar
                label={t.budgetTotal}
                spent={data.expenses.total}
                limit={data.budget}
              />
            ) : (
              <p className="text-text-muted">
                {t.budgetNotSet}{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={props.onOpenSettings}
                >
                  {t.budgetOpenSettings}
                </button>
              </p>
            )}
          </div>
          <div className="space-y-4">
            {limited.length > 0 ? (
              limited.map((c) => (
                <BudgetBar
                  key={c.id}
                  label={c.name}
                  category={c}
                  spent={data.expenses.byCategory[c.id] ?? 0}
                  limit={c.monthly_budget}
                />
              ))
            ) : (
              <p className="text-sm text-text-muted">{t.noCategoryLimits}</p>
            )}
          </div>
        </section>
      )}

      {data && (
        <MonthOverview
          month={month}
          rows={data.monthRows}
          expenses={data.expenses}
          categories={data.categories}
        />
      )}

      {data && (
        <section
          aria-labelledby="transactions-heading"
          className="space-y-3 pt-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h3 id="transactions-heading" className="text-lg font-semibold">
              {t.transactions}
            </h3>
            <label className="block">
              <span className="label">{t.filter}</span>
              <select
                value={filter ?? ""}
                onChange={(e) =>
                  setFilter(e.target.value ? Number(e.target.value) : null)
                }
                className="field"
              >
                <option value="">{t.allCategories}</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {data.transactions.length === 0 ? (
            <p className="text-text-muted">{t.empty}</p>
          ) : (
            <ul className="list">
              {data.transactions.map((tx) => {
                const category = byId.get(tx.category_id);
                return (
                  <li
                    key={tx.id}
                    className="flex flex-wrap items-center row gap-x-4 gap-y-2 px-5 py-3"
                  >
                    <span className="w-24 text-sm text-text-muted">
                      {formatDate(tx.date)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <CategoryLabel category={category} />
                      {tx.note && (
                        <span className="block truncate pl-7.5 text-sm text-text-muted">
                          {tx.note}
                        </span>
                      )}
                    </span>
                    <span
                      className={`order-last min-w-24 text-right ${tx.kind === "income" ? "text-success" : ""}`}
                    >
                      {tx.kind === "income" ? "+" : ""}
                      {formatMoney(tx.amount)}
                    </span>
                    <span
                      className={`flex gap-1 ${confirming === tx.id ? "" : "quiet"}`}
                    >
                      {confirming === tx.id ? (
                        <>
                          <button
                            type="button"
                            className="btn border-danger text-danger"
                            onClick={() => void remove(tx.id)}
                          >
                            {t.confirmDelete}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setConfirming(null)}
                          >
                            {t.cancel}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => props.onEdit(tx)}
                          >
                            {t.edit}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setConfirming(tx.id)}
                          >
                            {t.delete}
                          </button>
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
