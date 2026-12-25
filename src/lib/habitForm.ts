import type { HabitInput, HabitType } from "../db/habits";
import { ui } from "../i18n";
import type { Frequency } from "./habits";
import { parseValue } from "./habitValue";

/** Habit dialog fields as typed (HAB-01). */
export interface HabitFormValues {
  name: string;
  icon: string;
  identity: string;
  type: HabitType;
  target: string;
  unit: string;
  frequency: Frequency;
  daysMask: number; // bit 0 = Monday
  weeklyTarget: string;
  anchor: string;
  minVersion: string;
  minValue: string;
  atMost: boolean; // HAB-11
  perWeek: boolean; // HAB-12, with weekly_count
  remindAt: string; // HAB-13, "" = no reminder
}

export type HabitFormResult =
  | { ok: true; value: HabitInput }
  | {
      ok: false;
      error: "name" | "icon" | "target" | "min" | "days" | "weekly";
    };

export const emptyHabitForm: HabitFormValues = {
  name: "",
  icon: "✅",
  identity: "",
  type: "check",
  target: "",
  unit: "",
  frequency: "daily",
  daysMask: 0,
  weeklyTarget: "",
  anchor: "",
  minVersion: "",
  minValue: "",
  atMost: false,
  perWeek: false,
  remindAt: "",
};

const words = ui.habits.templates;

/** HAB-09: templates from PRD kap. 10 ("Den bez utrácení" is HabitDialog's auto option, HAB-10). */
export const HABIT_TEMPLATES: (HabitFormValues & { name: string })[] = [
  {
    ...emptyHabitForm,
    name: words.sleep.name,
    icon: "😴",
    minVersion: words.sleep.min,
  },
  {
    ...emptyHabitForm,
    name: words.training.name,
    icon: "🏋️",
    type: "duration",
    target: "45",
    unit: "min",
    frequency: "weekly_count",
    weeklyTarget: "4",
    minVersion: words.training.min,
    minValue: "10",
  },
  {
    ...emptyHabitForm,
    name: words.study.name,
    icon: "🎓",
    type: "duration",
    target: "90",
    unit: "min",
    frequency: "days",
    daysMask: 0b0001111, // Po–Čt
    minVersion: words.study.min,
    minValue: "15",
  },
  {
    ...emptyHabitForm,
    name: words.reading.name,
    icon: "📖",
    type: "count",
    target: "10",
    unit: words.reading.unit,
    minVersion: words.reading.min,
    minValue: "1",
  },
  {
    ...emptyHabitForm,
    name: words.water.name,
    icon: "💧",
    type: "count",
    target: "8",
    unit: words.water.unit,
    minVersion: words.water.min,
    minValue: "4",
  },
];

/** The form for a <select> value: an index above, "" = a habit of one's own. */
export function templateForm(choice: string): HabitFormValues {
  return choice === "" ? emptyHabitForm : HABIT_TEMPLATES[Number(choice)];
}

const whole = (text: string) =>
  /^\d+$/.test(text.trim()) ? Number(text.trim()) : null;
const textOrNull = (text: string) => text.trim() || null;

/** HAB-01 validation at the UI → DB boundary (NFR-07). */
export function validateHabitForm(values: HabitFormValues): HabitFormResult {
  const name = values.name.trim();
  if (name.length < 1 || name.length > 40) return { ok: false, error: "name" };
  const icon = values.icon.trim();
  if (!icon) return { ok: false, error: "icon" };

  const perWeek =
    values.perWeek &&
    values.type !== "check" &&
    values.frequency === "weekly_count";
  const atMost = values.atMost && values.type !== "check" && !perWeek;
  let target: number | null = null;
  let minValue: number | null = null;
  if (values.type !== "check") {
    target = parseValue(values.target);
    if (target === null || target <= 0) return { ok: false, error: "target" };
    if (values.minValue.trim() && !atMost && !perWeek) {
      minValue = parseValue(values.minValue);
      if (minValue === null || minValue <= 0 || minValue >= target)
        return { ok: false, error: "min" };
    }
  }

  const daysMask = values.frequency === "days" ? values.daysMask : null;
  if (daysMask !== null && (daysMask < 1 || daysMask > 127))
    return { ok: false, error: "days" };
  const weeklyTarget =
    values.frequency !== "weekly_count"
      ? null
      : perWeek
        ? 1 // the DB wants one, the total decides
        : whole(values.weeklyTarget);
  if (
    values.frequency === "weekly_count" &&
    (weeklyTarget === null || weeklyTarget < 1 || weeklyTarget > 7)
  )
    return { ok: false, error: "weekly" };

  return {
    ok: true,
    value: {
      name,
      icon,
      identity: textOrNull(values.identity),
      type: values.type,
      target_value: target,
      unit: values.type === "check" ? null : textOrNull(values.unit),
      frequency: values.frequency,
      days_mask: daysMask,
      weekly_target: weeklyTarget,
      anchor: textOrNull(values.anchor),
      min_version: textOrNull(values.minVersion),
      min_value: minValue,
      at_most: atMost ? 1 : 0,
      per_week: perWeek ? 1 : 0,
      remind_at: /^([01]\d|2[0-3]):[0-5]\d$/.test(values.remindAt)
        ? values.remindAt
        : null,
    },
  };
}
