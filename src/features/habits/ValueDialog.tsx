import { useState, type FormEvent } from "react";
import { setLog, type Habit, type StoredLog } from "../../db/habits";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { formatDate } from "../../lib/dates";
import { statusForValue, type LogStatus } from "../../lib/habits";
import { formatValue, parseValue } from "../../lib/habitValue";
import { dialogClass, useModalDialog } from "../useModalDialog";

const t = ui.habits;

/** HAB-03, UX-01: how much it really was on one day of a count/duration habit. */
export function ValueDialog(props: {
  db: Db;
  habit: Habit;
  date: string;
  log: StoredLog | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { db, habit, date, log } = props;
  const target = habit.target_value ?? 0;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const [text, setText] = useState(
    log && log.value !== null ? formatValue(log.value, null) : "",
  );
  const [error, setError] = useState<string | null>(null);

  async function save(status: LogStatus | null, value: number | null) {
    try {
      await setLog(db, habit.id, date, status, value);
      props.onSaved();
    } catch {
      setError(ui.saveError);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = parseValue(text);
    if (value === null) {
      setError(t.valueError);
      return;
    }
    // statusForValue only here, when writing: a later target change keeps history.
    void (value === 0 && !habit.at_most
      ? save(null, null)
      : save(
          habit.per_week // HAB-12: every number adds to the week
            ? "done"
            : statusForValue(
                value,
                target,
                habit.min_value,
                habit.at_most === 1,
              ),
          value,
        ));
  }

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="value-title"
      className={dialogClass}
    >
      <form onSubmit={submit} className="space-y-4">
        <h2 id="value-title" className="text-lg font-semibold">
          {t.valueTitle(habit.name, formatDate(date))}
        </h2>
        <label className="block">
          <span className="label">{t.value(habit.unit)}</span>
          <input
            data-autofocus
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="field text-2xl"
          />
          <span className="text-sm text-text-muted">
            {(habit.per_week
              ? t.valueWeek
              : habit.at_most
                ? t.valueAtMost
                : t.valueTarget)(formatValue(target, habit.unit))}
          </span>
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {habit.frequency !== "weekly_count" && log?.status !== "rest" && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void save("rest", null)}
            >
              {t.status.rest}
            </button>
          )}
          {log && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void save(null, null)}
            >
              {t.valueClear}
            </button>
          )}
          <button type="button" onClick={props.onClose} className="btn ml-auto">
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
