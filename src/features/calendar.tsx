import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type FormEvent } from "react";
import { ui } from "../i18n";
import {
  dayEvents,
  parseCalendar,
  type Calendar,
  type CalendarEvent,
} from "../lib/calendar";
import { formatMoment } from "../lib/dates";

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

interface Day {
  events: CalendarEvent[];
  note: string | null; // why the events may not be up to date
}

/** KAL-01: the events of a day, null without a calendar. Asks for news itself. */
export function useCalendarDay(date: string, dataVersion: number): Day | null {
  const [day, setDay] = useState<Day | null>(null);

  useEffect(() => {
    let current = true;
    const read = async () => {
      const on = (await list()).filter((c) => c.enabled);
      if (on.length === 0) return current && setDay(null);
      const { calendars, broken } = await load();
      const old = on.filter((c) => c.failed).map((c) => c.fetched_at);
      if (!current) return;
      setDay({
        events: dayEvents(calendars, date),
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
  }, [date, dataVersion]);

  return day;
}

export function EventList({ events }: { events: CalendarEvent[] }) {
  return (
    <ul className="space-y-1.5">
      {events.map((event, i) => (
        <li key={i} className="flex gap-4">
          <span className="w-28 shrink-0 text-text-muted">
            {event.allDay
              ? t.allDay
              : event.start && event.end
                ? `${event.start}–${event.end}`
                : event.start
                  ? event.start
                  : t.until(event.end ?? "")}
          </span>
          <span className="min-w-0">{event.title || t.untitled}</span>
        </li>
      ))}
    </ul>
  );
}

/** KAL-01 on Dnes. Not there at all without a calendar. */
export function CalendarCard(props: { today: string; dataVersion: number }) {
  const day = useCalendarDay(props.today, props.dataVersion);
  if (!day) return null;
  return (
    <section aria-labelledby="calendar-heading" className="panel">
      <h2 id="calendar-heading" className="label mb-3">
        {t.today}
      </h2>
      {day.events.length === 0 ? (
        <p className="text-text-muted">{t.nothing}</p>
      ) : (
        <EventList events={day.events} />
      )}
      {day.note && (
        <p className="mt-3 text-sm text-text-muted" role="status">
          {day.note}
        </p>
      )}
    </section>
  );
}

const reason = (cause: unknown) =>
  t.errors[cause as keyof typeof t.errors] ?? ui.saveError;

/** KAL-02: Settings → Systém. */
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
