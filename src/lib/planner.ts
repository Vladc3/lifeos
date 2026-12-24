// KAL-03, KAL-04: which days an event is on and what a day of the calendar shows.
// Pure: today and all data come as parameters.
import type { CategoryKind } from "../db/categories";
import type { DailyTask } from "../db/dailyTasks";
import type { CalendarEvent } from "./calendar";
import {
  addDays,
  daysBetween,
  isValidDate,
  isoWeekday,
  monthOf,
  shiftMonth,
} from "./dates";
import { paymentDate, type RecurringSchedule } from "./recurring";

export const REPEATS = ["daily", "weekly", "monthly"] as const;
export type Repeat = (typeof REPEATS)[number];

export interface EventInput {
  title: string;
  date: string; // the first day of a repeating one
  start: string | null; // "HH:MM", null = all day
  end: string | null;
  repeat: Repeat | null;
  until: string | null; // the last day it can be on
}

export interface PlannedEvent extends EventInput {
  id: number;
  skips: string; // days taken out, each followed by a comma
}

export function occursOn(event: PlannedEvent, date: string): boolean {
  if (date < event.date || (event.until && date > event.until)) return false;
  if (event.skips.includes(date)) return false;
  switch (event.repeat) {
    case null:
      return date === event.date;
    case "daily":
      return true;
    case "weekly":
      return daysBetween(event.date, date) % 7 === 0;
    case "monthly": // like CALC-11: the 31st is the last day of a shorter month
      return date === paymentDate(monthOf(date), Number(event.date.slice(8)));
  }
}

export type FirstDay = 1 | 7; // Monday or Sunday (ISO)

/** The seven days of the week a date is in. */
export function weekDays(date: string, first: FirstDay): string[] {
  const start = addDays(date, -((isoWeekday(date) - first + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Whole weeks that cover a month (YYYY-MM). */
export function monthGrid(month: string, first: FirstDay): string[] {
  const days: string[] = [];
  for (
    let monday = weekDays(`${month}-01`, first)[0];
    monday < `${shiftMonth(month, 1)}-01`;
    monday = addDays(monday, 7)
  )
    days.push(...weekDays(monday, first));
  return days;
}

/**
 * A change of all days of a series, opened from one of them: when that day moved,
 * the start and the days taken out move by the same step.
 */
export function shiftSeries(
  event: PlannedEvent,
  occurrence: string,
  input: EventInput,
): EventInput & { skips: string } {
  if (!input.repeat) return { ...input, skips: "" };
  const step = daysBetween(occurrence, input.date);
  return {
    ...input,
    date: addDays(event.date, step),
    skips: event.skips.replace(/[\d-]+/g, (day) => addDays(day, step)),
  };
}

export interface EventForm {
  title: string;
  date: string;
  allDay: boolean;
  start: string;
  end: string;
  repeat: Repeat | "";
  until: string;
}

export type EventError = "title" | "date" | "start" | "end" | "until";

export function validateEventForm(
  form: EventForm,
): { ok: true; value: EventInput } | { ok: false; error: EventError } {
  const title = form.title.trim();
  const fail = (error: EventError) => ({ ok: false as const, error });
  if (title.length < 1 || title.length > 80) return fail("title");
  if (!isValidDate(form.date)) return fail("date");
  const start = form.allDay ? null : form.start;
  const end = form.allDay ? null : form.end || null;
  if (start === "") return fail("start");
  if (start && end && end <= start) return fail("end");
  const until = (form.repeat && form.until) || null;
  if (until && (!isValidDate(until) || until < form.date)) return fail("until");
  return {
    ok: true,
    value: {
      title,
      date: form.date,
      start,
      end,
      repeat: form.repeat || null,
      until,
    },
  };
}

export interface PlannedPayment {
  key: string;
  date: string;
  name: string;
  amount: number;
  kind: CategoryKind;
}

/** Recurring payments still to come between two days; the past ones are entries. */
export function plannedPayments(
  payments: (RecurringSchedule & {
    id: number;
    name: string;
    amount: number;
    kind: CategoryKind;
  })[],
  runs: { recurring_id: number; month: string }[],
  from: string,
  to: string,
  today: string,
): PlannedPayment[] {
  const found: PlannedPayment[] = [];
  for (
    let month = monthOf(from);
    month <= monthOf(to);
    month = shiftMonth(month, 1)
  )
    for (const p of payments) {
      const date = paymentDate(month, p.day_of_month);
      if (p.archived_at || month < p.first_month) continue;
      if (date <= today || date < from || date > to) continue;
      if (runs.some((r) => r.recurring_id === p.id && r.month === month))
        continue;
      found.push({
        key: `r${p.id}-${month}`,
        date,
        name: p.name,
        amount: p.amount,
        kind: p.kind,
      });
    }
  return found;
}

export interface DayGoal {
  id: number;
  name: string;
  deadline: string;
}

export interface PlanData {
  tasks: DailyTask[];
  events: PlannedEvent[];
  external: Record<string, CalendarEvent[]>; // by day, read-only (KAL-01)
  payments: PlannedPayment[];
  goals: DayGoal[];
}

export type DayItem = { key: string; title: string } & (
  | {
      kind: "event";
      event: PlannedEvent;
      start: string | null;
      end: string | null;
    }
  | { kind: "external"; start: string | null; end: string | null }
  | { kind: "goal" }
  | { kind: "payment"; payment: PlannedPayment }
  | { kind: "task"; task: DailyTask }
);

/** What a day shows: all day first, then goals, payments and tasks, then by time. */
export function dayItems(date: string, data: PlanData): DayItem[] {
  const own = data.events
    .filter((e) => occursOn(e, date))
    .map((event) => ({
      key: `e${event.id}`,
      kind: "event" as const,
      title: event.title,
      event,
      start: event.start,
      end: event.end,
      allDay: event.start === null,
    }));
  const added = (data.external[date] ?? []).map((e, i) => ({
    key: `x${i}`,
    kind: "external" as const,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: e.allDay,
  }));
  const events = [...own, ...added];
  return [
    ...events.filter((e) => e.allDay),
    ...data.goals
      .filter((g) => g.deadline === date)
      .map((g) => ({ key: `g${g.id}`, kind: "goal" as const, title: g.name })),
    ...data.payments
      .filter((p) => p.date === date)
      .map((payment) => ({
        key: payment.key,
        kind: "payment" as const,
        title: payment.name,
        payment,
      })),
    ...data.tasks
      .filter((t) => t.date === date)
      .map((task) => ({
        key: `t${task.id}`,
        kind: "task" as const,
        title: task.title,
        task,
      })),
    ...events
      .filter((e) => !e.allDay)
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "")),
  ];
}
