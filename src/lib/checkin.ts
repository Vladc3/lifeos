// HAB-07 and CALC-12 (plan F5, F5): when a check-in is due and what it says.
// Pure: Rust only ticks, the caller reads the clock and shows the notification.
import { ui } from "../i18n";
import { formatMoney } from "./money";
import type { UntilPayday } from "./untilPayday";

export type CheckinKind = "morning" | "evening" | "journal";

/** settings keys; null = missing (the default time, the diary is off), "" = turned off. */
export interface CheckinSettings {
  checkin_morning: string | null; // "HH:MM"
  checkin_evening: string | null;
  checkin_sent_morning: string | null; // the day it was sent, YYYY-MM-DD
  checkin_sent_evening: string | null;
  checkin_journal?: string | null; // NAS-02
  checkin_sent_journal?: string | null;
}

export const DEFAULT_TIMES: Record<CheckinKind, string> = {
  morning: "07:30",
  evening: "21:00",
  journal: "20:30",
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
  for (const kind of ["morning", "evening", "journal"] as const) {
    const set =
      settings[`checkin_${kind}`] ??
      (kind === "journal" ? "" : DEFAULT_TIMES[kind]);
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
  /** CALC-14; null = no balance and no budget yet. */
  money: { plan: UntilPayday; source: "money" | "budget" } | null;
  spentToday: number; // haléře
  moneyHidden?: boolean; // FIN-16
  reviewDue: boolean; // REV-01, see stats.ts
  journalDue?: boolean; // DEN-01; never what the entry says
  locked?: boolean; // NFR-06: a locked app shows no data, not even here
}

function moneyLine({ plan, source }: NonNullable<CheckinInput["money"]>) {
  const t = ui.checkin;
  if (plan.state === "short")
    return (source === "budget" ? t.ceilingOver : t.moneyShort)(
      formatMoney(plan.missing),
    );
  return t.money(formatMoney(plan.state === "left" ? plan.left : 0));
}

/** CALC-12. The evening one also asks for the diary (DEN-01) and review (REV-01). */
export function checkinContent(input: CheckinInput): {
  title: string;
  body: string;
} {
  const t = ui.checkin;
  const title = input.kind === "journal" ? ui.modules.journal : t[input.kind];
  if (input.locked) return { title, body: t.locked };
  if (input.kind === "journal") return { title, body: t.journal };
  const habits = input.habits.filter((h) => !h.auto);
  if (input.kind === "morning") {
    const parts = [habits.length === 0 ? t.noHabits : t.habits(habits.length)];
    if (input.money) parts.push(moneyLine(input.money));
    return { title, body: parts.join(" ") };
  }
  const missing = habits.filter((h) => !h.logged).map((h) => h.name);
  const parts = [
    missing.length > 0 ? t.missing(missing.join(", ")) : t.allDone,
  ];
  if (!input.moneyHidden) parts.push(t.spent(formatMoney(input.spentToday)));
  if (input.journalDue) parts.push(t.journal);
  if (input.reviewDue) parts.push(t.review);
  return { title, body: parts.join(" ") };
}
