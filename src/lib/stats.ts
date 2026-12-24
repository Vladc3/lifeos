// HAB-08 statistics and REV-02 week results as pure functions. What a day or
// a week was comes from habits.ts; this file only adds it up.
import { addDays, isoWeekday, monthOf, shiftMonth, weekStart } from "./dates";
import {
  dayUnits,
  isLoggable,
  isSuccess,
  weekGoal,
  weekResults,
  type HabitLog,
  type HabitRule,
  type Pause,
  type Units,
} from "./habits";

const percentOf = ({ done, planned }: Units) =>
  planned === 0 ? null : Math.round((done / planned) * 100);

/**
 * CALC-04 as "done of planned". weekly_count has no planned days, so it counts
 * by weeks (plan F6, G1): planned = the target, done = successes up to the
 * target. A week belongs to the period it ends in; the running or a partial
 * week counts only once it is met (same rule as the streak).
 */
export function habitUnits(
  habit: HabitRule,
  pauses: Pause[],
  logs: HabitLog[],
  from: string,
  to: string,
  today: string,
): Units {
  if (habit.frequency !== "weekly_count")
    return dayUnits(habit, pauses, logs, from, to, today);
  const target = weekGoal(habit);
  // HAB-12: a week of 25 km weighs as one thing to do, not as 25.
  const weight = habit.per_week ? target : 1;
  const units = { done: 0, planned: 0 };
  for (const week of weekResults(habit, pauses, logs, today)) {
    const sunday = addDays(week.monday, 6);
    if (sunday < from || sunday > to || week.judged === "skip") continue;
    units.done += Math.min(week.successes, target) / weight;
    units.planned += target / weight;
  }
  return units;
}

/** REV-02: one habit in one week, null when it had nothing to do. */
export function weekResult(
  habit: HabitRule,
  pauses: Pause[],
  logs: HabitLog[],
  monday: string,
  today: string,
): (Units & { percent: number }) | null {
  const sunday = addDays(monday, 6);
  let units: Units;
  if (habit.frequency === "weekly_count") {
    const active = Array.from({ length: 7 }, (_, d) => addDays(monday, d)).some(
      (date) => isLoggable(habit, pauses, date, today),
    );
    const week = weekResults(habit, pauses, logs, today).find(
      (w) => w.monday === monday,
    );
    // A past week cut by a pause or the start is left out, as on Návyky.
    const partial = week?.judged === "skip" && monday < weekStart(today);
    if (!active || !week || partial) return null;
    units = { done: week.successes, planned: weekGoal(habit) };
  } else units = dayUnits(habit, pauses, logs, monday, sunday, today);
  const percent = percentOf(units);
  return percent === null
    ? null
    : { ...units, percent: Math.min(100, percent) };
}

export interface StatsRow {
  habit: HabitRule & { name: string; icon: string; identity: string | null };
  pauses: Pause[];
  logs: HabitLog[];
}

export interface TrendDay {
  day: number;
  percent: number | null; // null = nothing planned that day
}

const TOP = 5;

/** HAB-08 for one month (YYYY-MM): consistency, trend, top habits, votes. */
export function monthStats(rows: StatsRow[], month: string, today: string) {
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const add = (all: Units[]): Units => ({
    done: all.reduce((sum, u) => sum + u.done, 0),
    planned: all.reduce((sum, u) => sum + u.planned, 0),
  });

  const habits = rows.map(({ habit, pauses, logs }) => ({
    name: habit.name,
    icon: habit.icon,
    units: habitUnits(habit, pauses, logs, first, last, today),
  }));
  const top = habits
    .flatMap(({ name, icon, units }) => {
      const percent = percentOf(units);
      return percent === null ? [] : [{ name, icon, percent }];
    })
    .sort((a, b) => b.percent - a.percent)
    .slice(0, TOP);

  // By days: weekly_count has no planned day, so it is not in the trend.
  const daily = rows.filter((r) => r.habit.frequency !== "weekly_count");
  const trend: TrendDay[] = [];
  for (let date = first; date <= last && date <= today; date = addDays(date, 1))
    trend.push({
      day: Number(date.slice(8)),
      percent: percentOf(
        add(
          daily.map((r) =>
            dayUnits(r.habit, r.pauses, r.logs, date, date, today),
          ),
        ),
      ),
    });

  // Identity votes: a success is a vote even in a week that missed its target.
  const byIdentity = new Map<string, number>();
  for (const { habit, pauses, logs } of rows) {
    if (!habit.identity) continue;
    const count = logs.filter(
      (log) =>
        monthOf(log.date) === month &&
        log.date <= today &&
        isSuccess(log.status) &&
        isLoggable(habit, pauses, log.date, today),
    ).length;
    if (count > 0)
      byIdentity.set(
        habit.identity,
        (byIdentity.get(habit.identity) ?? 0) + count,
      );
  }
  const votes = [...byIdentity]
    .map(([identity, count]) => ({ identity, count }))
    .sort((a, b) => b.count - a.count);

  return {
    percent: percentOf(add(habits.map((h) => h.units))),
    top,
    trend,
    votes,
  };
}

/** REV-01: Sunday without a review of the current week. */
export function reviewDue(today: string, reviewedWeeks: string[]): boolean {
  return isoWeekday(today) === 7 && !reviewedWeeks.includes(weekStart(today));
}

/** UX-01: what last week's look back wanted to change, for this week's Dnes. */
export function planForWeek(
  today: string,
  reviews: { week_start: string; change_next: string }[],
): string | null {
  const last = addDays(weekStart(today), -7);
  return reviews.find((r) => r.week_start === last)?.change_next || null;
}
