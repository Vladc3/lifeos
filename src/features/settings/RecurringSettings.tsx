import { useEffect, useState, type FormEvent } from "react";
import { listAccounts, type Account } from "../../db/accounts";
import { listCategories, type Category } from "../../db/categories";
import {
  archiveRecurring,
  createRecurring,
  listRecurring,
  updateRecurring,
  type Recurring,
} from "../../db/recurring";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { accountOptions } from "../../lib/accounts";
import { formatAmountInput, formatMoney } from "../../lib/money";
import {
  validateRecurringForm,
  type RecurringFormValues,
} from "../../lib/recurringForm";
import { categoryOptions } from "../../lib/transactionForm";
import { CategoryLabel } from "../CategoryIcon";
import { AccountSelect } from "../finance/AccountSelect";
import { dialogClass, useModalDialog } from "../useModalDialog";
import { deleteRecurring } from "../../db/remove";
import { DeleteButton } from "../DeleteButton";

const t = ui.recurring;

/** FIN-05: add, edit, archive and delete recurring payments. */
export function RecurringSettings({ db, today }: { db: Db; today: string }) {
  const [payments, setPayments] = useState<Recurring[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Recurring | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      listRecurring(db),
      listCategories(db),
      listAccounts(db, today),
    ]).then(
      ([recurring, list, accounts]) => {
        setAccounts(accounts);
        setPayments(recurring);
        setCategories(list);
      },
      () => setError(ui.loadError),
    );
  }, [db, today, version]);

  const reload = () => setVersion((v) => v + 1);

  async function archive(id: number) {
    setError(null);
    try {
      await archiveRecurring(db, id, today);
      reload();
    } catch {
      setError(ui.saveError);
    }
  }

  const byId = new Map(categories.map((c) => [c.id, c]));

  function row(payment: Recurring) {
    const category = byId.get(payment.category_id);
    return (
      <li key={payment.id} className="row px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="min-w-0 flex-1">
            <CategoryLabel category={category} text={payment.name} />
          </span>
          <span className="order-1 text-sm text-text-muted">
            {accounts.length > 1 &&
              `${accounts.find((a) => a.id === payment.account_id)?.name ?? ""} · `}
            {t.everyMonth(payment.day_of_month)}
          </span>
          <span className="order-2 min-w-20 text-right">
            {categories.find((c) => c.id === payment.category_id)?.kind ===
            "income"
              ? "+"
              : "−"}
            {formatMoney(payment.amount)}
          </span>
          <span className="quiet flex gap-1">
            {!payment.archived_at && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(payment)}
                >
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void archive(payment.id)}
                >
                  {t.archive}
                </button>
              </>
            )}
            <DeleteButton
              name={payment.name}
              warning={ui.remove.recurring}
              onDelete={async () => {
                if ((await deleteRecurring(db, payment.id)) === "in_use")
                  return ui.remove.paymentUsed;
                reload();
              }}
            />
          </span>
        </div>
      </li>
    );
  }

  const active = payments.filter((p) => !p.archived_at);
  const archived = payments.filter((p) => p.archived_at);

  return (
    <section aria-labelledby="recurring-heading" className="space-y-3 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recurring-heading" className="text-xl font-semibold">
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
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {payments.length === 0 && <p className="text-text-muted">{t.empty}</p>}
      {active.length > 0 && <ul className="list">{active.map(row)}</ul>}
      {archived.length > 0 && (
        <div>
          <h3 className="label mb-1">{t.archived}</h3>
          <ul className="list">{archived.map(row)}</ul>
        </div>
      )}
      {editing && (
        <RecurringDialog
          key={editing === "new" ? "new" : `edit-${editing.id}`}
          db={db}
          today={today}
          categories={categories}
          accounts={accounts}
          payment={editing === "new" ? null : editing}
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

function RecurringDialog(props: {
  db: Db;
  today: string;
  categories: Category[];
  accounts: Account[];
  payment: Recurring | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { db, today, categories, payment } = props;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const currentCategoryId = payment?.category_id ?? null;
  const [values, setValues] = useState<RecurringFormValues>(() => ({
    name: payment?.name ?? "",
    amount: payment ? formatAmountInput(payment.amount) : "",
    kind: categories.find((c) => c.id === currentCategoryId)?.kind ?? "expense",
    categoryId: payment ? String(payment.category_id) : "",
    day: payment ? String(payment.day_of_month) : "",
  }));
  const choice = accountOptions(props.accounts, payment?.account_id ?? null);
  const [accountId, setAccountId] = useState(
    String(payment?.account_id ?? choice[0]?.id ?? ""),
  );
  const [error, setError] = useState<string | null>(null);

  const set = (change: Partial<RecurringFormValues>) =>
    setValues((v) => ({ ...v, ...change }));
  const options = categoryOptions(categories, values.kind, currentCategoryId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = validateRecurringForm(values, categories, currentCategoryId);
    if (!result.ok) {
      setError(t.errors[result.error]);
      return;
    }
    const input = {
      ...result.value,
      account_id: accountId ? Number(accountId) : undefined,
    };
    try {
      if (payment) await updateRecurring(db, payment.id, input, today);
      else await createRecurring(db, input, today);
      props.onSaved();
    } catch {
      setError(ui.saveError);
    }
  }

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="recurring-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="recurring-title" className="text-xl font-semibold">
          {payment ? t.editPayment : t.newPayment}
        </h2>
        <label className="block">
          <span className="label">{t.name}</span>
          <input
            data-autofocus
            maxLength={40}
            value={values.name}
            onChange={(e) => set({ name: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="label">{ui.transactionDialog.amount}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            value={values.amount}
            onChange={(e) => set({ amount: e.target.value })}
            className="field"
          />
        </label>
        <fieldset className="flex gap-6">
          <legend className="label mb-1">{ui.transactionDialog.kind}</legend>
          {(["expense", "income"] as const).map((kind) => (
            <label key={kind} className="flex items-center gap-2">
              <input
                type="radio"
                name="recurring-kind"
                checked={values.kind === kind}
                onChange={() => set({ kind, categoryId: "" })}
                className="accent-text"
              />
              {ui.money[kind]}
            </label>
          ))}
        </fieldset>
        <label className="block">
          <span className="label">{ui.transactionDialog.category}</span>
          <select
            value={values.categoryId}
            onChange={(e) => set({ categoryId: e.target.value })}
            className="field"
          >
            <option value="" />
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {choice.length > 1 && (
          <AccountSelect
            label={ui.accounts.account}
            accounts={choice}
            value={accountId}
            onChange={setAccountId}
          />
        )}
        <label className="block">
          <span className="label">{t.day}</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            value={values.day}
            onChange={(e) => set({ day: e.target.value })}
            className="field w-24"
          />
          <span className="text-sm text-text-muted">
            {payment ? t.editHint : t.dayHint}
          </span>
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className="btn">
            {ui.transactionDialog.cancel}
          </button>
          <button type="submit" className="btn btn-primary">
            {ui.transactionDialog.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
