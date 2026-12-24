import { useEffect, useState, type FormEvent } from "react";
import {
  createTransfer,
  lastUsedAccount,
  listAccounts,
  updateTransfer,
  type Account,
  type Transfer,
} from "../../db/accounts";
import {
  listCategories,
  type Category,
  type CategoryKind,
} from "../../db/categories";
import {
  createTransaction,
  updateTransaction,
  type Transaction,
} from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { accountOptions, validateTransferForm } from "../../lib/accounts";
import { formatAmountInput } from "../../lib/money";
import {
  categoryOptions,
  validateTransactionForm,
  type TransactionFormValues,
} from "../../lib/transactionForm";
import { AccountSelect } from "./AccountSelect";
import { dialogClass, useModalDialog } from "../useModalDialog";

export type TransactionDialogState =
  | { mode: "new"; kind: CategoryKind }
  | { mode: "edit"; transaction: Transaction }
  | { mode: "edit-transfer"; transfer: Transfer };

interface Props {
  db: Db;
  state: TransactionDialogState;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

const t = ui.transactionDialog;

type Values = Omit<TransactionFormValues, "kind"> & {
  kind: CategoryKind | "transfer"; // FIN-14
  accountId: string; // <select> values, "" = the default one
  toId: string;
};

function initialValues(state: TransactionDialogState, today: string): Values {
  if (state.mode === "new")
    return {
      amount: "",
      kind: state.kind,
      categoryId: "",
      date: today,
      note: "",
      accountId: "",
      toId: "",
    };
  if (state.mode === "edit-transfer")
    return {
      amount: formatAmountInput(state.transfer.amount),
      kind: "transfer",
      categoryId: "",
      date: state.transfer.date,
      note: state.transfer.note ?? "",
      accountId: String(state.transfer.from_account_id),
      toId: String(state.transfer.to_account_id),
    };
  const tx = state.transaction;
  return {
    amount: formatAmountInput(tx.amount),
    kind: tx.kind,
    categoryId: String(tx.category_id),
    date: tx.date,
    note: tx.note ?? "",
    refund: tx.refund === 1,
    accountId: String(tx.account_id),
    toId: "",
  };
}

/** FIN-01 quick entry, FIN-14 transfers and FIN-02 editing in one dialog (plan F2, E9/E10). */
export function TransactionDialog({
  db,
  state,
  today,
  onClose,
  onSaved,
}: Props) {
  const { ref, onCancel } = useModalDialog(onClose);
  const editing = state.mode === "edit" ? state.transaction : null;
  const transfer = state.mode === "edit-transfer" ? state.transfer : null;
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [lastUsed, setLastUsed] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [values, setValues] = useState(() => initialValues(state, today));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      listCategories(db),
      listAccounts(db, today),
      lastUsedAccount(db),
    ]).then(
      ([categories, accounts, lastUsed]) => {
        setAccounts(accounts);
        setLastUsed(lastUsed);
        setCategories(categories);
      },
      () => setError(ui.loadError),
    );
  }, [db, today]);

  const isTransfer = values.kind === "transfer";
  const options =
    values.kind === "transfer"
      ? []
      : categoryOptions(
          categories ?? [],
          values.kind,
          editing?.category_id ?? null,
        );
  const usedAccounts = transfer
    ? [transfer.from_account_id, transfer.to_account_id]
    : [editing?.account_id ?? null];
  const accountChoice = accountOptions(accounts, ...usedAccounts);
  const accountId = values.accountId || String(lastUsed ?? "");
  const toId =
    values.toId ||
    String(accountChoice.find((a) => String(a.id) !== accountId)?.id ?? "");
  // The first category of the kind until the user picks one.
  const categoryId = options.some((c) => String(c.id) === values.categoryId)
    ? values.categoryId
    : String(options[0]?.id ?? "");

  const set = (change: Partial<Values>) =>
    setValues((v) => ({ ...v, ...change }));

  // Both return the save itself, or null after showing what is wrong.
  function checkTransfer() {
    const result = validateTransferForm(
      { ...values, fromId: accountId, toId },
      accounts,
      transfer ? [transfer.from_account_id, transfer.to_account_id] : [],
    );
    if (!result.ok) {
      const { error } = result;
      setError(
        error === "account" || error === "same"
          ? ui.accounts.errors[error]
          : t.errors[error],
      );
      return null;
    }
    return () =>
      transfer
        ? updateTransfer(db, transfer.id, result.value)
        : createTransfer(db, result.value);
  }

  function check(kind: CategoryKind) {
    const result = validateTransactionForm(
      { ...values, kind, categoryId },
      categories ?? [],
      editing?.category_id ?? null,
    );
    if (!result.ok) {
      const minus = /^\s*[-−]/.test(values.amount);
      setError(
        result.error === "amount" && kind === "expense" && minus
          ? t.errors.minus
          : t.errors[result.error],
      );
      return null;
    }
    const input = {
      ...result.value,
      account_id: accountId ? Number(accountId) : undefined,
    };
    return () =>
      editing
        ? updateTransaction(db, editing.id, input)
        : createTransaction(db, input);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!categories || saving) return;
    const save =
      values.kind === "transfer" ? checkTransfer() : check(values.kind);
    if (!save) return;
    setSaving(true);
    try {
      await save();
      onSaved(); // the parent closes the dialog only after a successful save
    } catch {
      setError(ui.saveError);
      setSaving(false);
    }
  }

  // A transaction does not turn into a transfer: they are different records.
  const kinds: Values["kind"][] =
    editing || accountChoice.length < 2
      ? ["expense", "income"]
      : ["expense", "income", "transfer"];

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="transaction-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="transaction-title" className="text-xl font-semibold">
          {editing
            ? t.titleEdit
            : transfer
              ? ui.accounts.editTransfer
              : t.titleNew}
        </h2>

        <label className="block">
          <span className="label">{t.amount}</span>
          <input
            data-autofocus
            inputMode="decimal"
            autoComplete="off"
            value={values.amount}
            onChange={(e) => set({ amount: e.target.value })}
            className="field text-2xl"
          />
        </label>

        {!transfer && (
          <fieldset className="flex gap-6">
            <legend className="label mb-1">{t.kind}</legend>
            {kinds.map((kind) => (
              <label key={kind} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="kind"
                  checked={values.kind === kind}
                  onChange={() => set({ kind })}
                  className="accent-text"
                />
                {kind === "transfer" ? ui.accounts.transfer : ui.money[kind]}
              </label>
            ))}
          </fieldset>
        )}

        {!isTransfer && (
          <label className="block">
            <span className="label">{t.category}</span>
            <select
              value={categoryId}
              onChange={(e) => set({ categoryId: e.target.value })}
              className="field"
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {values.kind === "expense" && (
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={values.refund ?? false}
              onChange={(e) => set({ refund: e.target.checked })}
            />
            {t.refund}
          </label>
        )}
        {values.kind === "expense" && values.refund && (
          <p className="text-sm text-text-muted">{t.refundHint}</p>
        )}

        {(isTransfer || accountChoice.length > 1) && (
          <div className="grid grid-cols-2 gap-4">
            <AccountSelect
              label={isTransfer ? ui.accounts.from : ui.accounts.account}
              accounts={accountChoice}
              value={accountId}
              onChange={(accountId) => set({ accountId })}
            />
            {isTransfer && (
              <AccountSelect
                label={ui.accounts.to}
                accounts={accountChoice}
                value={toId}
                onChange={(toId) => set({ toId })}
              />
            )}
          </div>
        )}

        <label className="block">
          <span className="label">{t.date}</span>
          <input
            type="date"
            value={values.date}
            onChange={(e) => set({ date: e.target.value })}
            className="field"
          />
        </label>

        <label className="block">
          <span className="label">{t.note}</span>
          <input
            value={values.note}
            onChange={(e) => set({ note: e.target.value })}
            className="field"
          />
        </label>

        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn">
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving || !categories}
            className="btn btn-primary"
          >
            {t.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
