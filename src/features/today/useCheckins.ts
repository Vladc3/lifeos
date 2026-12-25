import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { listEvents } from "../../db/events";
import { listHabits, listLogs, listPauses } from "../../db/habits";
import { hasEntry, journalDue } from "../../db/journal";
import { loadMoneyToday } from "../../db/moneyToday";
import { listReviews } from "../../db/reviews";
import { claimCheckin, claimReminders, getSetting } from "../../db/settings";
import { spentOn } from "../../db/transactions";
import type { Db } from "../../db/types";
import {
  checkinContent,
  dueCheckin,
  type CheckinKind,
} from "../../lib/checkin";
import { ui } from "../../i18n";
import { addDays, todayLocal } from "../../lib/dates";
import { isLoggable, needsToday } from "../../lib/habits";
import { dueEvents, habitDue, reminderContent } from "../../lib/reminders";
import { reviewDue } from "../../lib/stats";
import { notify } from "../notify";

/** Habits that can be logged today, and whether they already are. */
async function habitsToday(db: Db, today: string) {
  const [habits, logs, pauses] = await Promise.all([
    listHabits(db),
    listLogs(db, today),
    listPauses(db),
  ]);
  const of = <T extends { habit_id: number }>(rows: T[], id: number) =>
    rows.filter((row) => row.habit_id === id);
  return habits
    .filter(
      (h) => !h.archived_at && isLoggable(h, of(pauses, h.id), today, today),
    )
    .map((h) => ({
      name: h.name,
      auto: h.auto_rule !== null,
      remindAt: h.remind_at,
      logged: !needsToday(h, of(pauses, h.id), of(logs, h.id), today),
    }));
}

/** KAL-06, HAB-13: what to remind of now. */
async function reminders(db: Db, now: string, last: string, locked: boolean) {
  const today = now.slice(0, 10);
  const events = await listEvents(db, today, addDays(today, 1));
  const texts = dueEvents(now, last, events).map(({ event, on }) =>
    reminderContent(event, on, today, locked),
  );
  // The logs are read only when a time has really come.
  const due = (h: { remindAt?: string | null }) =>
    habitDue(now, last, h.remindAt);
  const any = (await listHabits(db)).some((h) =>
    due({ remindAt: h.remind_at }),
  );
  const habits = any ? (await habitsToday(db, today)).filter(due) : [];
  for (const h of habits)
    if (!h.auto && !h.logged)
      texts.push(
        locked
          ? { title: ui.modules.habits, body: ui.checkin.locked }
          : { title: h.name, body: ui.checkin.habit },
      );
  return texts;
}

/** CALC-12 input from the DB: today's loggable habits, limit and spending. */
async function checkinInput(
  db: Db,
  kind: CheckinKind,
  today: string,
  ownJournal: boolean, // it has a reminder of its own, not asked for twice
) {
  const [habits, money, spentToday, reviews, noEntry, hidden] =
    await Promise.all([
      habitsToday(db, today),
      loadMoneyToday(db, today),
      spentOn(db, today),
      listReviews(db),
      journalDue(db, today),
      getSetting(db, "finance_hidden"),
    ]);
  return {
    kind,
    habits,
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
    let last: string | null = null; // up to when reminders were looked at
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
        const minute = `${today} ${time.slice(0, 5)}`;
        last ??= (await getSetting(db, "reminded_until")) ?? "2000-01-01 00:00";
        const texts = await reminders(db, minute, last, locked);
        if (texts.length > 0 && (await claimReminders(db, minute)))
          for (const text of texts) await notify(text);
        last = minute;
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
        await notify(content);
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
