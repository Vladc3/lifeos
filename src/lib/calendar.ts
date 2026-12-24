// KAL-01: what a day holds in the added calendars. Pure: iCal text and a day in,
// events out. Repeating and time zones are counted by ical.js (plan K6).
import ICAL from "ical.js";

export type Calendar = ICAL.Component;

export interface CalendarEvent {
  title: string;
  allDay: boolean;
  start: string | null; // local "HH:MM", null = all day or since the day before
  end: string | null; // null = all day, until the next day or no length
}

// A daily event for 50 years; a broken rule must not freeze the app.
const MAX_OCCURRENCES = 20_000;

/** ical.js refuses a whole file for one bad value, so a bad event is cut out. */
function parse(text: string) {
  try {
    return ICAL.parse(text);
  } catch {
    const kept = text.replace(
      /^BEGIN:VEVENT[^]*?^END:VEVENT\r?\n?/gm,
      (event) => {
        try {
          ICAL.parse(event);
          return event;
        } catch {
          return "";
        }
      },
    );
    return ICAL.parse(kept);
  }
}

/** Throws when the text is not a calendar. */
export function parseCalendar(text: string): Calendar {
  const calendar = new ICAL.Component(parse(text) as unknown[]);
  if (calendar.name !== "vcalendar") throw new Error("not a calendar");
  return calendar;
}

/** Events of all calendars on a day (YYYY-MM-DD): all-day ones, then by time. */
export const dayEvents = (calendars: Calendar[], date: string) =>
  rangeEvents(calendars, [date])[date];

/** The same for days in a row; the calendars are gone through only once. */
export function rangeEvents(
  calendars: Calendar[],
  dates: string[],
): Record<string, CalendarEvent[]> {
  const midnight = (date: string, plus = 0) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day + plus); // not +24 h: the clock changes
  };
  const from = midnight(dates[0]);
  const to = midnight(dates[dates.length - 1], 1);
  const found = calendars.flatMap((c) => occurrences(c, from, to));
  return Object.fromEntries(
    dates.map((date) => [
      date,
      found
        .flatMap(
          ([title, start, end]) =>
            onDay(title, start, end, midnight(date), midnight(date, 1)) ?? [],
        )
        .sort(
          (a, b) =>
            Number(b.allDay) - Number(a.allDay) ||
            (a.start ?? "").localeCompare(b.start ?? "") ||
            a.title.localeCompare(b.title),
        ),
    ]),
  );
}

function occurrences(calendar: Calendar, from: Date, to: Date) {
  const found: [string | null, ICAL.Time, ICAL.Time][] = [];
  const add = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    if (event.component.getFirstPropertyValue("status") === "CANCELLED") return;
    if (onDay(event.summary, start, end, from, to))
      found.push([event.summary, start, end]);
  };

  // An occurrence changed on its own is a separate VEVENT with the same UID.
  const events = calendar.getAllSubcomponents("vevent").flatMap((component) => {
    try {
      const event = new ICAL.Event(component, { exceptions: [] });
      return event.startDate ? [event] : [];
    } catch {
      return []; // one broken event must not hide the others
    }
  });
  const changed = events.filter((e) => e.isRecurrenceException());
  for (const event of events)
    try {
      if (event.isRecurrenceException() || !event.isRecurring()) {
        // Alone, not in its series: it may have moved here from any day.
        if (!event.isRecurrenceException() || !event.modifiesFuture())
          add(event, event.startDate, event.endDate);
        continue;
      }
      for (const other of changed)
        if (other.uid === event.uid) event.relateException(other);
      const next = event.iterator(skipAhead(event, from));
      for (let i = 0; i < MAX_OCCURRENCES; i++) {
        const time = next.next();
        if (!time) break;
        const { item, startDate, endDate } = event.getOccurrenceDetails(time);
        if (time.toJSDate() >= to && startDate.toJSDate() >= to) break;
        if (item.isRecurrenceException() && !item.modifiesFuture()) continue;
        add(item, startDate, endDate);
      }
    } catch {
      continue; // the same
    }
  return found;
}

/**
 * A daily or weekly series can run for years, so it starts just before the day.
 * Moved by whole weeks times the interval, the rule meets the same days and
 * times. Not with COUNT, which has to be counted from the start.
 */
function skipAhead(event: ICAL.Event, from: Date): ICAL.Time {
  const start = event.startDate.clone();
  const rules = event.component.getAllProperties("rrule");
  const rule = rules[0]?.getFirstValue();
  if (rules.length !== 1 || !(rule instanceof ICAL.Recur) || rule.count)
    return start;
  if (rule.freq !== "DAILY" && rule.freq !== "WEEKLY") return start;
  const step = 7 * rule.interval;
  const length = event.duration.toSeconds() / 86400;
  const days =
    (from.getTime() - start.toJSDate().getTime()) / 86_400_000 - length - 2;
  if (days > step) start.adjust(Math.floor(days / step) * step, 0, 0, 0);
  return start;
}

const clock = (time: Date) => time.toTimeString().slice(0, 5);

function onDay(
  title: string | null,
  startTime: ICAL.Time,
  endTime: ICAL.Time,
  from: Date,
  to: Date,
): CalendarEvent | null {
  const start = startTime.toJSDate();
  const end = endTime.toJSDate();
  const instant = end <= start;
  if (start >= to || (instant ? start < from : end <= from)) return null;
  if (startTime.isDate || (start <= from && end >= to))
    return { title: title ?? "", allDay: true, start: null, end: null };
  return {
    title: title ?? "",
    allDay: false,
    start: start >= from ? clock(start) : null,
    end: !instant && end < to ? clock(end) : null,
  };
}
