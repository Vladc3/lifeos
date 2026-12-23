// HAB-07 and CALC-12 (plan F5, F5): when a check-in is due and what it says.
// Pure: Rust only ticks, the caller reads the clock and shows the notification.
import { formatMoney } from "./money";

export type CheckinKind = "morning" | "evening";

/** settings keys; null = missing (the default time), "" = turned off. */
export interface CheckinSettings {
  checkin_morning: string | null; // "HH:MM"
  checkin_evening: string | null;
  checkin_sent_morning: string | null; // the day it was sent, YYYY-MM-DD
  checkin_sent_evening: string | null;
}

export const DEFAULT_TIMES: Record<CheckinKind, string> = {
  morning: "07:30",
  evening: "21:00",
};

const WINDOW = 120; // R3: sent only in [time, time + 2 min), never later

const seconds = (time: string) => {
  const [h = 0, m = 0, s = 0] = time.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

/** The check-in to send now, or null. `time` is local "HH:MM:SS". */
export function dueCheckin(
  today: string,
  time: string,
  settings: CheckinSettings,
): CheckinKind | null {
  const now = seconds(time);
  for (const kind of ["morning", "evening"] as const) {
    const set = settings[`checkin_${kind}`] ?? DEFAULT_TIMES[kind];
    if (set === "" || settings[`checkin_sent_${kind}`] === today) continue;
    // Seconds within one day, so the window never runs over midnight (P21).
    const start = seconds(set);
    if (now >= start && now < start + WINDOW) return kind;
  }
  return null;
}

export interface CheckinInput {
  kind: CheckinKind;
  /** Today's loggable habits; automatic ones (HAB-10) are left out here. */
  habits: { name: string; logged: boolean; auto: boolean }[];
  limit: number | null; // CALC-07 shown value in haléře, null = no budget
  spentToday: number; // haléře
  reviewDue: boolean; // REV-01, see stats.ts
  locked?: boolean; // NFR-06: a locked app shows no data, not even here
}

function habitsWord(count: number) {
  const rule = new Intl.PluralRules("cs").select(count);
  return rule === "one" ? "návyk" : rule === "few" ? "návyky" : "návyků";
}

/** CALC-12. The evening one also asks for the weekly review (REV-01). */
export function checkinContent(input: CheckinInput): {
  title: string;
  body: string;
} {
  const title = input.kind === "morning" ? "Dobré ráno" : "Večerní check-in";
  if (input.locked)
    return { title, body: "Odemkni Life OS a podívej se na dnešek." };
  const habits = input.habits.filter((h) => !h.auto);
  if (input.kind === "morning") {
    const count = habits.length;
    const parts = [
      count === 0
        ? "Dnes nemáš naplánovaný žádný návyk."
        : `Dnes máš ${count} ${habitsWord(count)}.`,
    ];
    if (input.limit !== null)
      parts.push(`Dnes můžeš utratit ${formatMoney(input.limit)}.`);
    return { title, body: parts.join(" ") };
  }
  const missing = habits.filter((h) => !h.logged).map((h) => h.name);
  const spent =
    `Dnes utraceno ${formatMoney(input.spentToday)}.` +
    (input.reviewDue ? " Je neděle, vyplň týdenní review." : "");
  return {
    title,
    body:
      missing.length > 0
        ? `Bez záznamu: ${missing.join(", ")}. ${spent}`
        : `Všechny návyky máš zapsané. ${spent}`,
  };
}
