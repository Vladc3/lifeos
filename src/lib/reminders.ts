// KAL-06, HAB-13: which reminders are due. Pure: the caller reads the clock,
// remembers the last look and shows the notifications.
import { ui } from "../i18n";
import { addDays, daysBetween } from "./dates";
import { occursOn, type PlannedEvent } from "./planner";

export const ALL_DAY_AT = "09:00";
const LATE = 2; // minutes, the same window as the check-ins (HAB-07)

/** Local minutes, counted on the wall clock: "a day before" is the same hour. */
const minutes = (moment: string) =>
  daysBetween("2000-01-01", moment.slice(0, 10)) * 24 * 60 +
  Number(moment.slice(11, 13)) * 60 +
  Number(moment.slice(14, 16));

export interface DueEvent {
  event: PlannedEvent;
  on: string; // the day it starts
}

/**
 * Reminders between the last look and now ("YYYY-MM-DD HH:MM"). One missed while
 * the computer slept still comes, as long as the event has not started.
 */
export function dueEvents(
  now: string,
  last: string,
  events: PlannedEvent[],
): DueEvent[] {
  const today = now.slice(0, 10);
  return [today, addDays(today, 1)].flatMap((on) =>
    events
      .filter((e) => {
        if (e.remind === null || !occursOn(e, on)) return false;
        const at = minutes(`${on} ${e.start ?? ALL_DAY_AT}`);
        const due = at - e.remind;
        const over = e.start ? at + LATE <= minutes(now) : on < today;
        return due <= minutes(now) && due > minutes(last) && !over;
      })
      .map((event) => ({ event, on })),
  );
}

/** A habit's own time. Never later, a habit has no start to catch. */
export function habitDue(
  now: string,
  last: string,
  remindAt: string | null | undefined,
): boolean {
  if (!remindAt) return false;
  const due = minutes(`${now.slice(0, 10)} ${remindAt}`);
  const at = minutes(now);
  return due <= at && at < due + LATE && due > minutes(last);
}

export function reminderContent(
  event: PlannedEvent,
  on: string,
  today: string,
  locked: boolean, // NFR-06: a locked app shows no data, not even here
): { title: string; body: string } {
  if (locked) return { title: ui.calendar.heading, body: ui.checkin.locked };
  const time = !event.start
    ? ui.calendar.allDay
    : event.end
      ? `${event.start}–${event.end}`
      : event.start;
  return {
    title: event.title,
    body: on === today ? time : `${ui.calendar.tomorrow} ${time}`,
  };
}
