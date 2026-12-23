import type { Account } from "../../db/accounts";
import { cs } from "../../i18n/cs";
import { moneyTotals } from "../../lib/accounts";
import { formatMoney } from "../../lib/money";
import { CategoryIcon } from "../CategoryIcon";

const t = cs.accounts;

/** FIN-15: all the money, FIN-13: the accounts. A click shows only one of them. */
export function AccountsPanel(props: {
  accounts: Account[];
  investments: { value: number }[];
  selected: number | null;
  onSelect: (id: number | null) => void;
  onBalance: (account: Account) => void;
}) {
  const { selected } = props;
  const active = props.accounts.filter((a) => !a.archived_at);
  const totals = moneyTotals(props.accounts, props.investments);
  const known = totals.unknown < active.length;
  const current = active.find((a) => a.id === selected);

  return (
    <section aria-labelledby="money-heading" className="panel space-y-5">
      <div>
        <h3 id="money-heading" className="label">
          {totals.unknown > 0 && known ? t.totalSoFar : t.total}
        </h3>
        {known && (
          <p
            className={`text-4xl font-semibold tracking-tight ${totals.total < 0 ? "text-danger" : ""}`}
          >
            {formatMoney(totals.total)}
          </p>
        )}
        {known && totals.investments > 0 && (
          <p className="mt-1 text-sm text-text-muted">
            {t.onAccounts(formatMoney(totals.accounts))} ·{" "}
            {t.inInvestments(formatMoney(totals.investments))}
          </p>
        )}
        {totals.unknown > 0 && (
          <p className="mt-1 text-sm text-text-muted">{t.fillHint}</p>
        )}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
        {active.map((account) => (
          <li key={account.id}>
            <button
              type="button"
              aria-pressed={selected === account.id}
              onClick={() =>
                account.balance === null
                  ? props.onBalance(account)
                  : props.onSelect(selected === account.id ? null : account.id)
              }
              className="w-full rounded-xl border border-border bg-text/4 px-4 py-3 text-left transition-colors duration-150 hover:bg-text/8 aria-pressed:border-text/60 aria-pressed:bg-text/12"
            >
              <span className="flex items-center gap-2 text-sm text-text-muted">
                <CategoryIcon icon={account.icon} />
                <span className="truncate">{account.name}</span>
              </span>
              <span
                className={`mt-1 block text-lg font-semibold ${(account.balance ?? 0) < 0 ? "text-danger" : ""}`}
              >
                {account.balance === null
                  ? t.fill
                  : formatMoney(account.balance)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {current && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-auto text-text-muted">
            {t.onlyAccount(current.name)}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => props.onBalance(current)}
          >
            {t.fixBalance}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => props.onSelect(null)}
          >
            {t.showAll}
          </button>
        </div>
      )}
    </section>
  );
}
