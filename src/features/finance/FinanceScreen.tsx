import { useEffect, useState } from "react";
import {
  deleteTransfer,
  listAccounts,
  listInvestmentMoves,
  listTransfers,
  type Account,
  type InvestmentMove,
  type Transfer,
} from "../../db/accounts";
import { listCategories, type Category } from "../../db/categories";
import { listInvestments, type Investment } from "../../db/investments";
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
import { formatMonth, monthOf, shiftMonth } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { AccountDialog } from "./AccountDialog";
import { AccountsPanel } from "./AccountsPanel";
import { BudgetBar } from "./BudgetBar";
import { EntryList } from "./EntryList";
import { MonthOverview } from "./MonthOverview";

interface Props {
  db: Db;
  today: string;
  dataVersion: number; // bumped after every save, so the screen reloads
  onNew: () => void;
  onEdit: (transaction: Transaction) => void;
  onEditTransfer: (transfer: Transfer) => void;
  onChanged: () => void;
  onOpenSettings: () => void;
}

interface Data {
  month: string; // what was loaded, so another month's numbers are never shown
  categories: Category[];
  transactions: Transaction[];
  monthRows: Transaction[]; // FIN-09 ignores the category filter
  expenses: ExpenseTotals;
  accounts: Account[];
  transfers: Transfer[];
  investments: Investment[];
  investmentMoves: InvestmentMove[];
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
  const [account, setAccount] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [balanceOf, setBalanceOf] = useState<Account | null>(null);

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
      const [
        categories,
        transactions,
        monthRows,
        expenses,
        budget,
        accounts,
        transfers,
        investments,
        investmentMoves,
      ] = await Promise.all([
        listCategories(db),
        listTransactions(db, month, filter),
        listTransactions(db, month),
        monthExpenses(db, month),
        getSetting(db, "monthly_budget"),
        listAccounts(db, today),
        listTransfers(db, month),
        listInvestments(db, month),
        listInvestmentMoves(db, month),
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
        accounts,
        transfers,
        investments,
        investmentMoves,
      });
    }
    load().catch(() => current && setError(cs.loadError));
    return () => {
      current = false;
    };
  }, [db, month, filter, dataVersion, today]);

  async function remove(action: () => Promise<void>) {
    try {
      await action();
      props.onChanged();
    } catch {
      setError(cs.saveError);
    }
  }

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
        <AccountsPanel
          accounts={data.accounts}
          investments={data.investments}
          selected={account}
          onSelect={setAccount}
          onBalance={setBalanceOf}
        />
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
            <p className="text-2xl font-semibold">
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
            <label className="ml-auto block">
              <span className="label">{t.search}</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="field"
              />
            </label>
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

          <EntryList
            transactions={data.transactions}
            // A category filter asks about spending, these have no category.
            transfers={filter === null ? data.transfers : []}
            investmentMoves={filter === null ? data.investmentMoves : []}
            categories={data.categories}
            accounts={data.accounts}
            account={account}
            query={query}
            onEdit={props.onEdit}
            onEditTransfer={props.onEditTransfer}
            onDelete={(tx) => void remove(() => deleteTransaction(db, tx.id))}
            onDeleteTransfer={(tr) =>
              void remove(() => deleteTransfer(db, tr.id))
            }
          />
        </section>
      )}
      {balanceOf && (
        <AccountDialog
          db={db}
          today={today}
          account={balanceOf}
          focusBalance
          onClose={() => setBalanceOf(null)}
          onSaved={() => {
            setBalanceOf(null);
            props.onChanged();
          }}
        />
      )}
    </div>
  );
}
