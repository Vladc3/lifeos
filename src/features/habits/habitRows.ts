import type { Habit, StoredLog, StoredPause } from "../../db/habits";

/** Every habit with its own logs and pauses, as src/lib expects them. */
export function habitRows(
  data: { habits: Habit[]; logs: StoredLog[]; pauses: StoredPause[] } | null,
) {
  return (data?.habits ?? []).map((habit) => ({
    habit,
    logs: data?.logs.filter((l) => l.habit_id === habit.id) ?? [],
    pauses: data?.pauses.filter((p) => p.habit_id === habit.id) ?? [],
  }));
}
