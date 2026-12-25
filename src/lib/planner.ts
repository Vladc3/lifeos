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

export const REPEATS = ["daily", "weekly", "monthly", "yearly"] as const;
export type Repeat = (typeof REPEATS)[number];

export const REMINDS = [0, 10, 60, 1440] as const;
export type Remind = (typeof REMINDS)[number];

export interface EventInput {
  title: string;
  date: string; // the first day of a repeating one
  start: string | null; // "HH:MM", null = all day
  end: string | null; // before the start = on the next day
  repeat: Repeat | null;
  until: string | null; // the last day it can be on
  remind: Remind | null; // KAL-06: minutes before the start, null = never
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
    case "yearly":
      return (
        date.slice(5, 7) === event.date.slice(5, 7) &&
        date === paymentDate(monthOf(date), Number(event.date.slice(8)))
      );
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

/**
 * A change of one day of a series and all later ones: they become a series of
 * their own. Of the days taken out only the later ones matter in it.
 */
export function splitSeries(
  event: PlannedEvent,
  occurrence: string,
  input: EventInput,
): EventInput & { skips: string } {
  const moved = shiftSeries(event, occurrence, input);
  if (!input.repeat) return moved;
  const skips = moved.skips.replace(/[\d-]+,/g, (day) =>
    day.slice(0, 10) > input.date ? day : "",
  );
  const day = Number(event.date.slice(8));
  // The 31st that is on the 28th in February: the month before is always long
  // enough to start from, its own day is taken out.
  if (
    input.repeat === "monthly" &&
    input.date === occurrence &&
    Number(occurrence.slice(8)) < day
  ) {
    const date = paymentDate(shiftMonth(monthOf(occurrence), -1), day);
    return { ...input, date, skips: `${date},${skips}` };
  }
  return { ...input, skips };
}

export interface EventForm {
  title: string;
  date: string;
  allDay: boolean;
  start: string;
  end: string;
  repeat: Repeat | "";
  until: string;
  remind: `${Remind}` | "";
}

export type EventError = "title" | "date" | "start" | "end" | "until";

export function validateEventForm(
  form: EventForm,
  first = form.date, // of a whole series: its first day, not the opened one
): { ok: true; value: EventInput } | { ok: false; error: EventError } {
  const title = form.title.trim();
  const fail = (error: EventError) => ({ ok: false as const, error });
  if (title.length < 1 || title.length > 80) return fail("title");
  if (!isValidDate(form.date)) return fail("date");
  const start = form.allDay ? null : form.start;
  const end = form.allDay ? null : form.end || null;
  if (start === "") return fail("start");
  if (start && end === start) return fail("end");
  const until = (form.repeat && form.until) || null;
  if (until && (!isValidDate(until) || until < first)) return fail("until");
  const before = form.remind === "" ? null : (Number(form.remind) as Remind);
  return {
    ok: true,
    value: {
      title,
      date: form.date,
      start,
      end,
      repeat: form.repeat || null,
      until,
      // All day: that day or the day before, minutes make no sense there.
      remind: before && !start && before < 1440 ? 0 : before,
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
      on: string; // the day it starts: the one before, after midnight
      start: string | null;
      end: string | null;
    }
  | { kind: "external"; start: string | null; end: string | null }
  | { kind: "goal" }
  | { kind: "payment"; payment: PlannedPayment }
  | { kind: "task"; task: DailyTask }
);

const overnight = (e: PlannedEvent) =>
  e.start !== null && e.end !== null && e.end < e.start && e.end !== "00:00";

/** What a day shows, the most fixed first: a full day hides what is last. */
export function dayItems(date: string, data: PlanData): DayItem[] {
  const row = (event: PlannedEvent, on: string) => ({
    key: `e${event.id}-${on}`,
    kind: "event" as const,
    title: event.title,
    event,
    on,
    start: on === date ? event.start : null,
    end: event.end,
    allDay: event.start === null,
  });
  const before = addDays(date, -1);
  const own = [
    ...data.events
      .filter((e) => overnight(e) && occursOn(e, before))
      .map((e) => row(e, before)),
    ...data.events.filter((e) => occursOn(e, date)).map((e) => row(e, date)),
  ];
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
    ...events
      .filter((e) => !e.allDay)
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "")),
    ...data.goals
      .filter((g) => g.deadline === date)
      .map((g) => ({ key: `g${g.id}`, kind: "goal" as const, title: g.name })),
    ...data.tasks
      .filter((t) => t.date === date)
      .map((task) => ({
        key: `t${task.id}`,
        kind: "task" as const,
        title: task.title,
        task,
      })),
    ...data.payments
      .filter((p) => p.date === date)
      .map((payment) => ({
        key: payment.key,
        kind: "payment" as const,
        title: payment.name,
        payment,
      })),
  ];
}
