import { useEffect, useState } from "react";
import {
  archiveAccount,
  listAccounts,
  restoreAccount,
  type Account,
} from "../../db/accounts";
import { generateRecurring } from "../../db/recurring";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { formatMoney } from "../../lib/money";
import { CategoryLabel } from "../CategoryIcon";
import { AccountDialog } from "../finance/AccountDialog";
import { deleteAccount } from "../../db/remove";
import { DeleteButton } from "../DeleteButton";

const t = ui.accounts;
const ERRORS = {
  not_empty: t.errors.notEmpty,
  in_use: t.errors.inUse,
  last: t.errors.last,
  name_taken: t.errors.nameTaken,
};

/** FIN-13: add, edit, archive and restore accounts. */
export function AccountSettings({ db, today }: { db: Db; today: string }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(
    null,
  );

  useEffect(() => {
    // Payments that came due first (CALC-11), they are part of the balances.
    generateRecurring(db, today)
      .catch(() => undefined) // Finance says so, the accounts still show
      .then(() => listAccounts(db, today))
      .then(setAccounts, () => setNotice({ id: 0, text: ui.loadError }));
  }, [db, today, version]);

  const reload = () => setVersion((v) => v + 1);

  async function run(
    id: number,
    action: () => Promise<"ok" | keyof typeof ERRORS>,
  ) {
    setNotice(null);
    try {
      const result = await action();
      if (result !== "ok") setNotice({ id, text: ERRORS[result] });
      reload();
    } catch {
      setNotice({ id, text: ui.saveError });
    }
  }

  function row(account: Account) {
    return (
      <li key={account.id} className="row px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="min-w-0 flex-1">
            <CategoryLabel category={account} />
          </span>
          {!account.archived_at && (
            <span
              className={`order-last min-w-20 text-right text-sm ${(account.balance ?? 0) < 0 ? "text-danger" : "text-text-muted"}`}
            >
              {account.balance === null ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing(account)}
                >
                  {t.fill}
                </button>
              ) : (
                formatMoney(account.balance)
              )}
            </span>
          )}
          <span className="quiet flex gap-1">
            {account.archived_at ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  void run(account.id, () => restoreAccount(db, account.id))
                }
              >
                {t.restore}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(account)}
                >
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    void run(account.id, () =>
                      archiveAccount(db, account.id, today),
                    )
                  }
                >
                  {t.archive}
                </button>
              </>
            )}
            <DeleteButton
              name={account.name}
              warning={ui.remove.account}
              onDelete={async () => {
                const result = await deleteAccount(db, account.id);
                if (result === "in_use") return ui.remove.accountUsed;
                if (result === "last") return ui.remove.accountLast;
                reload();
              }}
            />
          </span>
        </div>
        {notice?.id === account.id && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {notice.text}
          </p>
        )}
      </li>
    );
  }

  const active = accounts.filter((a) => !a.archived_at);
  const archived = accounts.filter((a) => a.archived_at);

  return (
    <section aria-labelledby="accounts-heading" className="space-y-3 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="accounts-heading" className="text-xl font-semibold">
          {t.title}
        </h2>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing("new")}
        >
          {t.add}
        </button>
      </div>
      {notice?.id === 0 && (
        <p role="alert" className="text-danger">
          {notice.text}
        </p>
      )}
      <ul className="list">{active.map(row)}</ul>
      {archived.length > 0 && (
        <div>
          <h3 className="label mb-1">{t.archived}</h3>
          <ul className="list">{archived.map(row)}</ul>
        </div>
      )}
      {editing && (
        <AccountDialog
          key={editing === "new" ? "new" : editing.id}
          db={db}
          today={today}
          account={editing === "new" ? null : editing}
          focusBalance={editing !== "new" && editing.balance === null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
