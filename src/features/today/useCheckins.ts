import { listen } from "@tauri-apps/api/event";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { useEffect } from "react";
import { listHabits, listLogs, listPauses } from "../../db/habits";
import { hasEntry, journalDue } from "../../db/journal";
import { loadMoneyToday } from "../../db/moneyToday";
import { listReviews } from "../../db/reviews";
import { claimCheckin, getSetting } from "../../db/settings";
import { spentOn } from "../../db/transactions";
import type { Db } from "../../db/types";
import {
  checkinContent,
  dueCheckin,
  type CheckinKind,
} from "../../lib/checkin";
import { todayLocal } from "../../lib/dates";
import { isLoggable, needsToday } from "../../lib/habits";
import { reviewDue } from "../../lib/stats";

/** CALC-12 input from the DB: today's loggable habits, limit and spending. */
async function checkinInput(
  db: Db,
  kind: CheckinKind,
  today: string,
  ownJournal: boolean, // it has a reminder of its own, not asked for twice
) {
  const [habits, logs, pauses, money, spentToday, reviews, noEntry, hidden] =
    await Promise.all([
      listHabits(db),
      listLogs(db, today),
      listPauses(db),
      loadMoneyToday(db, today),
      spentOn(db, today),
      listReviews(db),
      journalDue(db, today),
      getSetting(db, "finance_hidden"),
    ]);
  return {
    kind,
    habits: habits
      .filter(
        (h) =>
          !h.archived_at &&
          isLoggable(
            h,
            pauses.filter((p) => p.habit_id === h.id),
            today,
            today,
          ),
      )
      .map((h) => ({
        name: h.name,
        auto: h.auto_rule !== null,
        logged: !needsToday(
          h,
          pauses.filter((p) => p.habit_id === h.id),
          logs.filter((l) => l.habit_id === h.id),
          today,
        ),
      })),
    money: hidden ? null : money,
    moneyHidden: !!hidden,
    spentToday,
    journalDue: noEntry && !ownJournal,
    reviewDue: reviewDue(
      today,
      reviews.map((r) => r.week_start),
    ),
  };
}

/**
 * HAB-07 (plan F5, E1): Rust ticks every 30 s, this decides. The clock is read
 * fresh on every tick; the day is claimed before the notification is shown.
 * A click on the notification makes Rust show the window and emit open-today
 * (App.tsx). A locked app sends no data (NFR-06).
 */
export function useCheckins(db: Db | null, locked: boolean) {
  useEffect(() => {
    if (!db) return;
    let busy = false; // a slow DB must not let two ticks overlap
    async function tick(db: Db) {
      if (busy) return;
      busy = true;
      try {
        const now = new Date();
        const today = todayLocal(now);
        const time = now.toTimeString().slice(0, 8); // local HH:MM:SS
        const [
          done,
          morning,
          evening,
          journal,
          sentMorning,
          sentEvening,
          sentJournal,
        ] = await Promise.all(
          [
            "onboarding_done",
            "checkin_morning",
            "checkin_evening",
            "checkin_journal",
            "checkin_sent_morning",
            "checkin_sent_evening",
            "checkin_sent_journal",
          ].map((key) => getSetting(db, key)),
        );
        if (!done) return; // not before the onboarding (plan E3)
        const kind = dueCheckin(today, time, {
          checkin_morning: morning ?? null,
          checkin_evening: evening ?? null,
          checkin_sent_morning: sentMorning ?? null,
          checkin_sent_evening: sentEvening ?? null,
          checkin_journal: journal ?? null,
          checkin_sent_journal: sentJournal ?? null,
        });
        if (!kind) return;
        if (kind === "journal" && (await hasEntry(db, today))) return;
        // Content first: a failed read must not leave the day claimed and lost.
        const content = checkinContent({
          ...(await checkinInput(db, kind, today, !!journal)),
          locked,
        });
        if (!(await claimCheckin(db, kind, today))) return;
        const allowed =
          (await isPermissionGranted()) ||
          (await requestPermission()) === "granted";
        if (allowed) sendNotification(content);
      } catch (cause) {
        console.error(cause); // a missed check-in must not break the app
      } finally {
        busy = false;
      }
    }
    const ignore = () => undefined; // not in Tauri (npm run dev in a browser)
    const stop = listen("checkin-tick", () => void tick(db));
    return () => void stop.then((fn) => fn(), ignore);
  }, [db, locked]);
}
