import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type FormEvent } from "react";
import { ui } from "../i18n";
import { listEvents } from "../db/events";
import { getSetting, setSetting } from "../db/settings";
import type { Db } from "../db/types";
import {
  parseCalendar,
  rangeEvents,
  type Calendar,
  type CalendarEvent,
} from "../lib/calendar";
import { addDays, daysBetween, formatMoment } from "../lib/dates";
import { dayItems, type DayItem, type PlannedEvent } from "../lib/planner";

const t = ui.calendar;

/** What Rust tells about an added calendar (calendar.rs): never its address. */
interface Listed {
  id: number;
  name: string;
  host: string;
  enabled: boolean;
  fetched_at: number; // unix seconds
  failed: boolean;
}

const list = () => invoke<Listed[]>("list_calendars");

// Parsed once and kept: screens reload on every save, a calendar changes rarely.
let parsed: Promise<{ calendars: Calendar[]; broken: boolean }> | null = null;

function load() {
  parsed ??= invoke<string[]>("read_calendars").then((texts) => {
    const calendars = texts.flatMap((text) => {
      try {
        return [parseCalendar(text)];
      } catch {
        return [];
      }
    });
    return { calendars, broken: calendars.length < texts.length };
  });
  parsed.catch(() => (parsed = null)); // the next try reads again
  return parsed;
}

const forget = () => {
  parsed = null;
};

interface Range {
  days: Record<string, CalendarEvent[]>;
  note: string | null; // why the events may not be up to date
}

/** KAL-01: added events between two days, null without a calendar. Asks for news itself. */
export function useCalendarRange(
  from: string,
  to: string,
  dataVersion: number,
): Range | null {
  const [range, setRange] = useState<Range | null>(null);

  useEffect(() => {
    let current = true;
    const dates = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) =>
      addDays(from, i),
    );
    const read = async () => {
      const on = (await list()).filter((c) => c.enabled);
      if (on.length === 0) return current && setRange(null);
      const { calendars, broken } = await load();
      const old = on.filter((c) => c.failed).map((c) => c.fetched_at);
      if (!current) return;
      setRange({
        days: rangeEvents(calendars, dates),
        note: broken
          ? t.broken
          : old.length > 0
            ? t.stale(formatMoment(Math.min(...old)))
            : null,
      });
    };
    const start = async () => {
      await read(); // the last content first, the network may take a while
      if (await invoke<boolean>("refresh_calendars", { force: false }))
        forget();
      if (current) await read();
    };
    start().catch((cause: unknown) => console.error(cause));
    return () => {
      current = false;
    };
  }, [from, to, dataVersion]);

  return range;
}

type DayEvent = Extract<DayItem, { start: string | null }>;

/** KAL-01, KAL-04: own events of a day together with the added ones. */
export function useDayEvents(db: Db, date: string, dataVersion: number) {
  const [own, setOwn] = useState<PlannedEvent[]>([]);
  useEffect(() => {
    let current = true;
    listEvents(db, date, date).then(
      (events) => current && setOwn(events),
      (cause: unknown) => console.error(cause),
    );
    return () => {
      current = false;
    };
  }, [db, date, dataVersion]);
  const added = useCalendarRange(date, date, dataVersion);
  const events = dayItems(date, {
    tasks: [],
    payments: [],
    goals: [],
    events: own,
    external: added?.days ?? {},
  }).filter((item): item is DayEvent => "start" in item);
  return { events, connected: added !== null, note: added?.note ?? null };
}

export function timeText(event: { start: string | null; end: string | null }) {
  if (!event.start) return event.end ? t.until(event.end) : t.allDay;
  return event.end ? `${event.start}–${event.end}` : event.start;
}

export function EventList({ events }: { events: DayEvent[] }) {
  return (
    <ul className="space-y-1.5">
      {events.map((event) => (
        <li key={event.key} className="flex gap-4">
          <span className="w-28 shrink-0 text-text-muted">
            {timeText(event)}
          </span>
          <span className="min-w-0">{event.title || t.untitled}</span>
        </li>
      ))}
    </ul>
  );
}

/** KAL-01 on Dnes. Not there without a calendar on a day with no events. */
export function CalendarCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onOpen: () => void;
}) {
  const day = useDayEvents(props.db, props.today, props.dataVersion);
  const next = addDays(props.today, 1);
  const tomorrow = useDayEvents(props.db, next, props.dataVersion)
    .events // The end of a night shift is already in today.
    .filter((e) => e.start !== null || e.end === null);
  if (!day.connected && day.events.length + tomorrow.length === 0) return null;
  return (
    <section aria-labelledby="calendar-heading" className="panel">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="calendar-heading" className="label">
          {t.today}
        </h2>
        <button type="button" className="btn" onClick={props.onOpen}>
          {t.open}
        </button>
      </div>
      {day.events.length === 0 ? (
        <p className="text-text-muted">{t.nothing}</p>
      ) : (
        <EventList events={day.events} />
      )}
      {tomorrow.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <h3 className="label">{t.tomorrow}</h3>
          <EventList events={tomorrow} />
        </div>
      )}
      {day.note && (
        <p className="mt-3 text-sm text-text-muted" role="status">
          {day.note}
        </p>
      )}
    </section>
  );
}

/** KAL-03: only the calendar; streaks and saved weeks always start on Monday. */
export function FirstDaySetting({ db }: { db: Db }) {
  const [first, setFirst] = useState("1");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getSetting(db, "week_first_day").then(
      (saved) => setFirst(saved === "7" ? "7" : "1"),
      () => setFailed(true),
    );
  }, [db]);
  return (
    <section className="panel space-y-2">
      <label className="block">
        <span className="label">{t.firstDay}</span>
        <select
          value={first}
          onChange={(e) => {
            setFirst(e.target.value);
            setSetting(db, "week_first_day", e.target.value).then(
              () => setFailed(false),
              () => setFailed(true),
            );
          }}
          className="field"
        >
          <option value="1">{t.monday}</option>
          <option value="7">{t.sunday}</option>
        </select>
      </label>
      <p className="text-sm text-text-muted">{t.firstDayHint}</p>
      {failed && (
        <p role="alert" className="text-danger">
          {ui.saveError}
        </p>
      )}
    </section>
  );
}

const reason = (cause: unknown) =>
  t.errors[cause as keyof typeof t.errors] ?? ui.saveError;

/** KAL-02: Settings → Calendar. */
export function CalendarSettings() {
  const [calendars, setCalendars] = useState<Listed[] | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  useEffect(() => {
    list().then(setCalendars, (cause) => setError(reason(cause)));
  }, []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    let ok = true;
    try {
      await action();
    } catch (cause) {
      setError(reason(cause));
      ok = false;
    }
    forget();
    await list().then(setCalendars, () => undefined);
    setBusy(false);
    return ok;
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError(t.nameMissing);
    if (await run(() => invoke("add_calendar", { name, url }))) {
      setName("");
      setUrl("");
    }
  }

  return (
    <section aria-labelledby="calendars-heading" className="panel space-y-4">
      <h2 id="calendars-heading" className="label">
        {t.heading}
      </h2>
      {calendars && calendars.length > 0 && (
        <>
          <ul className="space-y-3">
            {calendars.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <label className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={c.enabled}
                    disabled={busy}
                    onChange={(event) =>
                      void run(() =>
                        invoke("enable_calendar", {
                          id: c.id,
                          enabled: event.target.checked,
                        }),
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{c.name}</span>
                    <span
                      className={`block text-sm ${c.failed ? "text-warning" : "text-text-muted"}`}
                    >
                      {c.host} ·{" "}
                      {(c.failed ? t.stale : t.updated)(
                        formatMoment(c.fetched_at),
                      )}
                    </span>
                  </span>
                </label>
                {confirming === c.id ? (
                  <>
                    <button
                      type="button"
                      className="btn border-danger text-danger"
                      disabled={busy}
                      onClick={() => {
                        setConfirming(null);
                        void run(() => invoke("delete_calendar", { id: c.id }));
                      }}
                    >
                      {t.confirmRemove}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setConfirming(null)}
                    >
                      {t.cancel}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setConfirming(c.id)}
                  >
                    {t.remove}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              void run(() => invoke("refresh_calendars", { force: true }))
            }
          >
            {t.refresh}
          </button>
        </>
      )}
      <form onSubmit={(event) => void add(event)} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <label>
            <span className="label">{t.name}</span>
            <input
              value={name}
              maxLength={40}
              onChange={(event) => setName(event.target.value)}
              className="field"
            />
          </label>
          <label>
            <span className="label">{t.url}</span>
            <input
              value={url}
              placeholder="https://…/basic.ics"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setUrl(event.target.value)}
              className="field"
            />
          </label>
        </div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? t.working : t.add}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p className="text-sm">{t.warning}</p>
      <details className="text-sm text-text-muted">
        <summary className="cursor-pointer">{t.where}</summary>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          {t.guide.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </details>
      <p className="text-sm text-text-muted">{t.hint}</p>
    </section>
  );
}
