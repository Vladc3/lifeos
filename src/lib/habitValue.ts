import { locale } from "../i18n";
import type { HabitLog } from "./habits";

/** A number of km, minutes or pages as typed: 0 or more, at most 2 decimals. */
export function parseValue(input: string): number | null {
  const text = input.replace(/\s/g, "").replace(",", ".");
  return /^\d{1,7}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

/** 8.25 → "8,25 km" by the language. */
export function formatValue(value: number, unit: string | null): string {
  const number = new Intl.NumberFormat(locale.tag, {
    maximumFractionDigits: 2,
  }).format(value);
  return unit ? `${number} ${unit}` : number;
}

/** UX-01: what was logged from `from` to `to`, rounded to 2 decimals. */
export function sumValues(logs: HabitLog[], from: string, to: string): number {
  const sum = logs
    .filter((l) => l.date >= from && l.date <= to)
    .reduce((total, l) => total + (l.value ?? 0), 0);
  return Math.round(sum * 100) / 100;
}
