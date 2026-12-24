import { useState, type FormEvent } from "react";
import {
  createAccount,
  setAccountBalance,
  setEveryday,
  updateAccount,
  type Account,
} from "../../db/accounts";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { parseBalance } from "../../lib/accounts";
import { ACCOUNT_ICONS } from "../../lib/categoryIcons";
import { formatAmountInput } from "../../lib/money";
import { IconPicker } from "../CategoryIcon";
import { dialogClass, useModalDialog } from "../useModalDialog";

const t = ui.accounts;

/** FIN-13: a new account, or its name, icon and today's balance. */
export function AccountDialog(props: {
  db: Db;
  today: string;
  account: Account | null;
  focusBalance?: boolean; // opened to fill in or correct the balance
  onClose: () => void;
  onSaved: () => void;
}) {
  const { db, today, account } = props;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const before =
    account && account.balance !== null
      ? formatAmountInput(account.balance)
      : "";
  const [name, setName] = useState(account?.name ?? "");
  const [icon, setIcon] = useState(account?.icon ?? "💳");
  const [balance, setBalance] = useState(before);
  const [everyday, setEverydayChecked] = useState(account?.everyday !== 0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const input = { name: name.trim(), icon };
    if (input.name.length < 1 || input.name.length > 40) {
      setError(t.errors.name);
      return;
    }
    // Untouched = only the name or icon changes, an unknown balance stays unknown.
    const untouched =
      account !== null && balance === before && !props.focusBalance;
    const halere = parseBalance(balance);
    if (!untouched && halere === null) {
      setError(t.errors.balance);
      return;
    }
    setSaving(true);
    try {
      const saved = account
        ? await updateAccount(db, account.id, input)
        : await createAccount(db, input, halere ?? 0, everyday);
      if (saved === "name_taken") {
        setError(t.errors.nameTaken);
        setSaving(false);
        return;
      }
      if (account) await setEveryday(db, account.id, everyday);
      if (account && !untouched && halere !== null)
        await setAccountBalance(db, account.id, halere, today);
      props.onSaved();
    } catch {
      setError(ui.saveError);
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="account-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="account-title" className="text-xl font-semibold">
          {account ? t.editAccount : t.newAccount}
        </h2>
        <label className="block">
          <span className="label">{t.name}</span>
          <input
            data-autofocus={props.focusBalance ? undefined : true}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
          />
        </label>
        <label className="block">
          <span className="label">{t.balance}</span>
          <input
            data-autofocus={props.focusBalance ? true : undefined}
            autoComplete="off"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            className="field text-2xl"
          />
          {before && (
            <span className="text-sm text-text-muted">{t.balanceHint}</span>
          )}
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={everyday}
            onChange={(e) => setEverydayChecked(e.target.checked)}
          />
          <span>
            {t.everyday}
            <span className="block text-sm text-text-muted">
              {t.everydayHint}
            </span>
          </span>
        </label>
        <IconPicker icons={ACCOUNT_ICONS} value={icon} onChange={setIcon} />
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className="btn">
            {ui.transactionDialog.cancel}
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {ui.transactionDialog.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
