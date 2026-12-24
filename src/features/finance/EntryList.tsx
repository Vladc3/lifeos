import { useState, type ReactNode } from "react";
import type { Account, InvestmentMove, Transfer } from "../../db/accounts";
import type { Category } from "../../db/categories";
import type { Transaction } from "../../db/transactions";
import { ui } from "../../i18n";
import { formatDay } from "../../lib/dates";
import { groupByDay, matchesSearch } from "../../lib/entries";
import { formatMoney } from "../../lib/money";
import { CategoryLabel } from "../CategoryIcon";

const t = ui.finance;

interface Entry {
  key: string;
  date: string;
  icon: { icon: string; color?: string; name: string } | undefined;
  detail: string; // account and note under the name
  accounts: number[];
  sign: "+" | "−" | "";
  amount: number;
  spent: number; // counts to the day's expenses
  edit?: () => void;
  remove?: () => void;
}

/** FIN-02: the month by days. Transfers and investment deposits are there too, so an account adds up. */
export function EntryList(props: {
  transactions: Transaction[];
  transfers: Transfer[];
  investmentMoves: InvestmentMove[];
  categories: Category[];
  accounts: Account[];
  account: number | null; // only this one
  query: string;
  onEdit: (transaction: Transaction) => void;
  onEditTransfer: (transfer: Transfer) => void;
  onDelete: (transaction: Transaction) => void;
  onDeleteTransfer: (transfer: Transfer) => void;
}) {
  const { account } = props;
  const [confirming, setConfirming] = useState<string | null>(null);
  const categories = new Map(props.categories.map((c) => [c.id, c]));
  const names = new Map(props.accounts.map((a) => [a.id, a.name]));
  // With one account its name would only repeat on every row.
  const several = props.accounts.length > 1;
  const detail = (...parts: (string | number | null | undefined | false)[]) =>
    parts.filter(Boolean).join(" · ");

  const entries: Entry[] = [
    ...props.transactions.map((tx): Entry => ({
      key: `transaction-${tx.id}`,
      date: tx.date,
      icon: categories.get(tx.category_id),
      detail: detail(
        tx.refund && t.refund,
        several && names.get(tx.account_id),
        tx.note,
      ),
      accounts: [tx.account_id],
      sign: tx.kind === "income" || tx.refund ? "+" : "",
      amount: tx.amount,
      spent: tx.kind === "income" ? 0 : tx.refund ? -tx.amount : tx.amount,
      edit: () => props.onEdit(tx),
      remove: () => props.onDelete(tx),
    })),
    ...props.transfers.map((tr): Entry => ({
      key: `transfer-${tr.id}`,
      date: tr.date,
      icon: { icon: "🔀", name: ui.accounts.transfer },
      detail: detail(
        `${names.get(tr.from_account_id)} → ${names.get(tr.to_account_id)}`,
        tr.note,
      ),
      accounts: [tr.from_account_id, tr.to_account_id],
      sign:
        account === tr.to_account_id
          ? "+"
          : account === tr.from_account_id
            ? "−"
            : "",
      amount: tr.amount,
      spent: 0,
      edit: () => props.onEditTransfer(tr),
      remove: () => props.onDeleteTransfer(tr),
    })),
    ...props.investmentMoves.map((move): Entry => ({
      key: `investment-${move.id}`,
      date: move.date,
      icon: { icon: "📈", name: ui.accounts.investmentDeposit(move.name) },
      detail: names.get(move.account_id) ?? "",
      accounts: [move.account_id],
      sign: account === null ? "" : "−",
      amount: move.amount,
      spent: 0,
    })),
  ];
  const shown = entries.filter(
    (e) =>
      (account === null || e.accounts.includes(account)) &&
      matchesSearch(props.query, [e.icon?.name, e.detail]),
  );

  if (shown.length === 0)
    return (
      <p className="text-text-muted">
        {props.query.trim() ? t.nothingFound : t.empty}
      </p>
    );

  function actions(entry: Entry): ReactNode {
    if (confirming === entry.key)
      return (
        <>
          <button
            type="button"
            className="btn border-danger text-danger"
            onClick={() => {
              setConfirming(null);
              entry.remove?.();
            }}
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
      );
    return (
      <>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => entry.edit?.()}
        >
          {t.edit}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setConfirming(entry.key)}
        >
          {t.delete}
        </button>
      </>
    );
  }

  return (
    <div className="list">
      {groupByDay(shown).map(({ date, rows }) => {
        const spent = rows.reduce((sum, row) => sum + row.spent, 0);
        return (
          <section key={date}>
            <h4 className="flex justify-between gap-4 bg-text/4 px-5 py-2 text-sm text-text-muted">
              <span>{formatDay(date)}</span>
              {spent !== 0 && <span>{formatMoney(spent)}</span>}
            </h4>
            <ul className="divide-y divide-border">
              {rows.map((entry) => (
                <li
                  key={entry.key}
                  className="row flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
                >
                  <span className="min-w-0 flex-1">
                    <CategoryLabel category={entry.icon} />
                    {entry.detail && (
                      <span className="block truncate pl-7.5 text-sm text-text-muted">
                        {entry.detail}
                      </span>
                    )}
                  </span>
                  <span
                    className={`order-last min-w-24 text-right ${entry.sign === "+" ? "text-success" : ""}`}
                  >
                    {entry.sign}
                    {formatMoney(entry.amount)}
                  </span>
                  {entry.edit && (
                    <span
                      className={`flex gap-1 ${confirming === entry.key ? "" : "quiet"}`}
                    >
                      {actions(entry)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
