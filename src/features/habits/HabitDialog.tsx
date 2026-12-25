import { useEffect, useState, type FormEvent } from "react";
import {
  buildingFull,
  createHabit,
  createNoSpendHabit,
  listHabits,
  listPauses,
  syncPhases,
  updateHabit,
  type Habit,
} from "../../db/habits";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { todayLocal } from "../../lib/dates";
import {
  HABIT_TEMPLATES,
  emptyHabitForm,
  templateForm,
  validateHabitForm,
  type HabitFormValues,
} from "../../lib/habitForm";
import { nearestToEstablish } from "../../lib/habits";
import { dialogClass, useModalDialog } from "../useModalDialog";
import { IconPicker } from "../CategoryIcon";
import { HABIT_ICONS } from "../../lib/categoryIcons";

const t = ui.habits;

/** HAB-05 + P7: why the limit blocks, and which habit gets there first. */
export async function limitMessage(db: Db, today: string): Promise<string> {
  const [habits, pauses] = await Promise.all([listHabits(db), listPauses(db)]);
  const building = habits.filter(
    (h) =>
      h.phase === "building" &&
      !h.archived_at &&
      !h.auto_rule &&
      !pauses.some((p) => p.habit_id === h.id && p.end_date === null),
  );
  const nearest = nearestToEstablish(building, today);
  if (!nearest) return ui.saveError;
  return nearest.gap > 0
    ? t.limitNearest(nearest.name, nearest.gap, nearest.weeks)
    : t.limitConsistency(nearest.name);
}

const autoForm: HabitFormValues = {
  ...emptyHabitForm,
  name: ui.habits.autoName,
  icon: "💸",
};

const formOf = (h: Habit): HabitFormValues => ({
  name: h.name,
  icon: h.icon,
  identity: h.identity ?? "",
  type: h.type,
  target: h.target_value?.toString() ?? "",
  unit: h.unit ?? "",
  frequency: h.frequency,
  daysMask: h.days_mask ?? 0,
  weeklyTarget: h.weekly_target?.toString() ?? "",
  anchor: h.anchor ?? "",
  minVersion: h.min_version ?? "",
  minValue: h.min_value?.toString() ?? "",
  atMost: h.at_most === 1,
  perWeek: h.per_week === 1,
  remindAt: h.remind_at ?? "",
});

/** HAB-01 + HAB-09: new habit (optionally from a template); HAB-02: edit. */
export function HabitDialog(props: {
  db: Db;
  habit: Habit | null;
  moneyHidden?: boolean; // FIN-16: no habit made from spending
  onClose: () => void;
  onSaved: () => void;
}) {
  const { habit } = props;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const [values, setValues] = useState<HabitFormValues>(() =>
    habit ? formOf(habit) : emptyHabitForm,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // HAB-10: the automatic habit has only a name and an icon to set.
  const [autoPicked, setAutoPicked] = useState(false);
  const isAuto = habit ? habit.auto_rule !== null : autoPicked;
  // P5: a frequency change recalculates the past, so it is confirmed once.
  const [confirmFrequency, setConfirmFrequency] = useState(false);

  // UX-01: the limit is said before the form is filled in, not after.
  useEffect(() => {
    if (habit) return;
    const today = todayLocal(new Date());
    buildingFull(props.db).then(
      async (full) => full && setError(await limitMessage(props.db, today)),
      () => undefined, // saving checks it again
    );
  }, [props.db, habit]);

  const set = (change: Partial<HabitFormValues>) =>
    setValues((v) => ({ ...v, ...change }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (isAuto && !habit) {
      setSaving(true);
      try {
        const saved = await createNoSpendHabit(
          props.db,
          todayLocal(new Date()),
        );
        if (saved === "exists") {
          setError(t.autoExists);
          setSaving(false);
        } else props.onSaved();
      } catch {
        setError(ui.saveError);
        setSaving(false);
      }
      return;
    }
    const result = validateHabitForm(values);
    if (!result.ok) {
      setError(t.errors[result.error]);
      return;
    }
    const v = result.value;
    if (
      habit &&
      !confirmFrequency &&
      (v.frequency !== habit.frequency ||
        v.days_mask !== habit.days_mask ||
        v.weekly_target !== habit.weekly_target ||
        v.per_week !== habit.per_week ||
        (v.per_week === 1 && v.target_value !== habit.target_value))
    ) {
      setConfirmFrequency(true);
      return;
    }
    setSaving(true);
    try {
      // "Today" at the moment of saving: the app may run for days (council F3).
      const today = todayLocal(new Date());
      if (habit) {
        await updateHabit(props.db, habit.id, v);
        props.onSaved();
        return;
      }
      await syncPhases(props.db, today); // the limit must not read a stale phase
      const saved = await createHabit(props.db, v, today);
      if (saved === "limit") {
        setError(await limitMessage(props.db, today));
        setSaving(false);
      } else props.onSaved();
    } catch {
      setError(ui.saveError);
      setSaving(false);
    }
  }

  const measured = values.type !== "check";
  const perWeek =
    measured && values.perWeek && values.frequency === "weekly_count"; // HAB-12

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="habit-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="habit-title" className="text-xl font-semibold">
          {habit ? t.editHabit : t.newHabit}
        </h2>

        <label className={habit ? "hidden" : "block"}>
          <span className="label">{t.template}</span>
          <select
            defaultValue=""
            onChange={(e) => {
              const auto = e.target.value === "auto";
              setAutoPicked(auto);
              setValues(auto ? autoForm : templateForm(e.target.value));
              setError(null);
            }}
            className="field"
          >
            <option value="">{t.noTemplate}</option>
            {HABIT_TEMPLATES.map((template, i) => (
              <option key={template.name} value={i}>
                {template.name}
              </option>
            ))}
            {!props.moneyHidden && (
              <option value="auto">{t.autoTemplate}</option>
            )}
          </select>
        </label>

        {isAuto && <p className="text-sm text-text-muted">{t.autoHint}</p>}

        <label className="block">
          <span className="label">{t.name}</span>
          <input
            data-autofocus
            value={values.name}
            disabled={isAuto && !habit}
            maxLength={40}
            onChange={(e) => set({ name: e.target.value })}
            className="field"
          />
        </label>
        {(!isAuto || habit) && (
          <IconPicker
            icons={HABIT_ICONS}
            fallback="✅"
            value={values.icon}
            onChange={(icon) => set({ icon })}
          />
        )}

        {!isAuto && (
          <>
            <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
              <legend className="label mb-1">{t.type}</legend>
              {(["check", "count", "duration"] as const).map((type) => (
                <label key={type} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="habit-type"
                    checked={values.type === type}
                    disabled={habit !== null}
                    onChange={() => set({ type })}
                    className="accent-text"
                  />
                  {t.types[type]}
                </label>
              ))}
              {habit && (
                <span className="w-full text-sm text-text-muted">
                  {t.typeLocked}
                </span>
              )}
            </fieldset>

            {measured && (
              <div className="flex gap-3">
                <label className="block flex-1">
                  <span className="label">
                    {perWeek ? t.targetWeek : t.target}
                  </span>
                  <input
                    inputMode="numeric"
                    value={values.target}
                    onChange={(e) => set({ target: e.target.value })}
                    className="field"
                  />
                </label>
                <label className="block flex-1">
                  <span className="label">{t.unit}</span>
                  <input
                    value={values.unit}
                    onChange={(e) => set({ unit: e.target.value })}
                    className="field"
                  />
                </label>
                <label
                  className={
                    values.atMost || perWeek ? "hidden" : "block flex-1"
                  }
                >
                  <span className="label">{t.minValue}</span>
                  <input
                    inputMode="numeric"
                    value={values.minValue}
                    onChange={(e) => set({ minValue: e.target.value })}
                    className="field"
                  />
                </label>
              </div>
            )}

            {measured && !perWeek && (
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={values.atMost}
                  onChange={(e) => set({ atMost: e.target.checked })}
                />
                {t.atMost}
              </label>
            )}

            <fieldset className="space-y-2">
              <legend className="label mb-1">{t.frequency}</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {(["daily", "days", "weekly_count"] as const).map(
                  (frequency) => (
                    <label key={frequency} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="habit-frequency"
                        checked={values.frequency === frequency && !perWeek}
                        onChange={() => set({ frequency, perWeek: false })}
                        className="accent-text"
                      />
                      {t.frequencies[frequency]}
                    </label>
                  ),
                )}
                {measured && (
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="habit-frequency"
                      checked={perWeek}
                      onChange={() =>
                        set({ frequency: "weekly_count", perWeek: true })
                      }
                      className="accent-text"
                    />
                    {t.weekTotal}
                  </label>
                )}
              </div>
              {values.frequency === "days" && (
                <div className="flex flex-wrap gap-3">
                  {t.weekdays.map((day, bit) => (
                    <label key={day} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={((values.daysMask >> bit) & 1) === 1}
                        onChange={() =>
                          set({ daysMask: values.daysMask ^ (1 << bit) })
                        }
                        className="accent-text"
                      />
                      {day}
                    </label>
                  ))}
                </div>
              )}
              {values.frequency === "weekly_count" && !perWeek && (
                <label className="block w-40">
                  <span className="label">{t.weeklyTarget}</span>
                  <input
                    inputMode="numeric"
                    value={values.weeklyTarget}
                    onChange={(e) => set({ weeklyTarget: e.target.value })}
                    className="field"
                  />
                </label>
              )}
            </fieldset>

            <label className="block w-40">
              <span className="label">{t.remindAt}</span>
              <input
                type="time"
                value={values.remindAt}
                onChange={(e) => set({ remindAt: e.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">{t.minVersion}</span>
              <input
                value={values.minVersion}
                onChange={(e) => set({ minVersion: e.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">{t.identity}</span>
              <input
                value={values.identity}
                onChange={(e) => set({ identity: e.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">{t.anchor}</span>
              <input
                value={values.anchor}
                onChange={(e) => set({ anchor: e.target.value })}
                className="field"
              />
            </label>
          </>
        )}

        {confirmFrequency && (
          <p role="alert" className="text-warning">
            {t.frequencyWarning}
          </p>
        )}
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
            {confirmFrequency ? t.frequencyConfirm : ui.transactionDialog.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
