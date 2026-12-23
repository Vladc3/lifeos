// DEN-02: one day looked back at. Pure, today is a parameter.
import { dayStatuses, type DayStatus } from "./habits";
import type { HabitLog, HabitRule, Pause } from "./habits";

/**
 * The habits of one day with their state (CALC-02), without those not planned.
 * "X times a week" has no missed day, so a past one without a log is left out.
 */
export function dayHabits<H extends HabitRule>(
  rows: { habit: H; pauses: Pause[]; logs: HabitLog[] }[],
  date: string,
  today: string,
): { habit: H; status: DayStatus }[] {
  return rows.flatMap(({ habit, pauses, logs }) => {
    const status = dayStatuses(habit, pauses, logs, date, date, today).get(
      date,
    );
    if (!status || status === "unscheduled") return [];
    if (status === "pending" && date < today) return [];
    return [{ habit, status }];
  });
}
