import { useState, type FormEvent } from "react";
import {
  addTask,
  deleteTask,
  updateTask,
  type DailyTask,
} from "../../db/dailyTasks";
import {
  changeFollowing,
  changeOneDay,
  createEvent,
  deleteEvent,
  deleteFollowing,
  skipDay,
  updateEvent,
} from "../../db/events";
import type { Db } from "../../db/types";
import { undoableEvent, undoableTask } from "../../db/undo";
import { ui } from "../../i18n";
import { addDays, daysBetween, isValidDate } from "../../lib/dates";
import {
  REMINDS,
  REPEATS,
  validateEventForm,
  type EventForm,
  type PlannedEvent,
} from "../../lib/planner";
import { DeleteButton } from "../DeleteButton";
import { dialogClass, useModalDialog } from "../useModalDialog";

const t = ui.planner;

export type DialogItem =
  | { kind: "new" }
  | { kind: "event"; event: PlannedEvent }
  | { kind: "task"; task: DailyTask };

const formOf = (item: DialogItem, date: string): EventForm => {
  const e = item.kind === "event" ? item.event : null;
  return {
    title: e?.title ?? (item.kind === "task" ? item.task.title : ""),
    date,
    allDay: e !== null && e.start === null,
    start: e?.start ?? "09:00",
    end: e ? (e.end ?? "") : "10:00",
    repeat: e?.repeat ?? "",
    until: e?.until ?? "",
    remind: !e ? "10" : e.remind === null ? "" : `${e.remind}`,
  };
};

/** SYS-07: what was done and the way back. */
export interface Undo {
  text: string;
  back: () => Promise<unknown>; // "full" = the day has no room any more
}

type Scope = "one" | "following" | "all";

const DAY = 24 * 60;
const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** The end moves with the start, so the event stays as long as it was. */
function endAfter(oldStart: string, end: string, start: string): string {
  if (!oldStart || !end || !start) return end;
  const at = (minutes(end) - minutes(oldStart) + minutes(start) + DAY) % DAY;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(at / 60))}:${two(at % 60)}`;
}

/** KAL-04, KAL-05: a new event or task, or a change of one. */
export function ItemDialog(props: {
  db: Db;
  item: DialogItem;
  date: string; // the day it was opened from
  onClose: () => void;
  onSaved: (date: string, undo: Undo | null) => void; // where it is now
}) {
  const { db, item, date } = props;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const [form, setForm] = useState(() => formOf(item, date));
  const [kind, setKind] = useState(item.kind === "task" ? "task" : "event");
  const series = item.kind === "event" && item.event.repeat !== null;
  const [scope, setScope] = useState<Scope>("one"); // of a repeating event
  const [untilTouched, setUntilTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (change: Partial<EventForm>) =>
    setForm((old) => ({ ...old, ...change }));

  /** The last day moves along too, so nothing falls off the end of the series. */
  function setDate(next: string) {
    const until = item.kind === "event" && item.event.until;
    const along = until && form.until && isValidDate(next) && !untilTouched;
    set({
      date: next,
      ...(along && { until: addDays(until, daysBetween(date, next)) }),
    });
  }

  async function saveTask(): Promise<string | null> {
    const title = form.title.trim();
    if (title.length < 1 || title.length > 80) return t.errors.title;
    if (!isValidDate(form.date)) return t.errors.date;
    const result =
      item.kind === "task"
        ? await updateTask(db, item.task.id, { title, date: form.date })
        : await addTask(db, form.date, title);
    return result === "full" ? ui.today.tasksFull : null;
  }

  async function saveEvent(): Promise<string | null> {
    const one = series && scope === "one";
    const result = validateEventForm(
      one ? { ...form, repeat: "", until: "" } : form,
      series && scope === "all" && isValidDate(form.date)
        ? addDays(item.event.date, daysBetween(date, form.date))
        : undefined,
    );
    if (!result.ok) return t.errors[result.error];
    if (item.kind !== "event") await createEvent(db, result.value);
    else if (one) await changeOneDay(db, item.event, date, result.value);
    else if (series && scope === "following")
      await changeFollowing(db, item.event, date, result.value);
    else await updateEvent(db, item.event, date, result.value);
    return null;
  }

  /** Something new has no way back, it can be deleted. */
  async function undoable(
    text: string,
    change: () => Promise<unknown>,
  ): Promise<Undo | null> {
    if (item.kind === "task")
      return { text, back: await undoableTask(db, item.task, change) };
    if (item.kind === "event")
      return { text, back: await undoableEvent(db, item.event, change) };
    await change();
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result: { problem: string | null } = { problem: null };
      const undo = await undoable(t.saved, async () => {
        result.problem = await (kind === "task" ? saveTask() : saveEvent());
      });
      setError(result.problem);
      if (!result.problem) return props.onSaved(form.date, undo);
    } catch {
      setError(ui.saveError);
    }
    setSaving(false);
  }

  async function remove() {
    const undo = await undoable(t.deleted, async () => {
      if (item.kind === "task") await deleteTask(db, item.task.id);
      if (item.kind === "event")
        await (!series || scope === "all"
          ? deleteEvent(db, item.event.id)
          : scope === "one"
            ? skipDay(db, item.event.id, date)
            : deleteFollowing(db, item.event, date));
    });
    props.onSaved(date, undo);
  }

  const heading =
    item.kind === "new" ? t.new : kind === "task" ? t.editTask : t.editEvent;

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="item-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="item-title" className="text-xl font-semibold">
          {heading}
        </h2>
        {item.kind === "new" && (
          <Choice
            label={t.kind}
            value={kind}
            options={[
              ["event", t.event],
              ["task", t.task],
            ]}
            onChange={setKind}
          />
        )}
        {series && (
          <Choice
            label={t.scope}
            value={scope}
            options={[
              ["one", t.onlyThisDay],
              ["following", t.following],
              ["all", t.allDays],
            ]}
            onChange={setScope}
          />
        )}
        <label className="block">
          <span className="label">{t.name}</span>
          <input
            data-autofocus
            value={form.title}
            maxLength={80}
            onChange={(e) => set({ title: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="label">{t.date}</span>
          <input
            type="date"
            value={form.date}
            onChange={(e) => setDate(e.target.value)}
            className="field"
          />
        </label>
        {kind === "task" ? (
          !error && <p className="text-sm text-text-muted">{t.taskHint}</p>
        ) : (
          <>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={form.allDay}
                onChange={(e) => set({ allDay: e.target.checked })}
              />
              {ui.calendar.allDay}
            </label>
            {!form.allDay && (
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="label">{t.from}</span>
                  <input
                    type="time"
                    value={form.start}
                    onChange={(e) => {
                      const start = e.target.value;
                      set({
                        start,
                        end: endAfter(form.start, form.end, start),
                      });
                    }}
                    className="field"
                  />
                </label>
                <label>
                  <span className="label">{t.to}</span>
                  <input
                    type="time"
                    value={form.end}
                    onChange={(e) => set({ end: e.target.value })}
                    className="field"
                  />
                </label>
              </div>
            )}
            {!form.allDay && form.end && form.end < form.start && (
              <p className="text-sm text-text-muted">{t.nextDay}</p>
            )}
            <label className="block">
              <span className="label">{t.remind}</span>
              <select
                value={
                  form.allDay && (form.remind === "10" || form.remind === "60")
                    ? "0"
                    : form.remind
                }
                onChange={(e) =>
                  set({ remind: e.target.value as EventForm["remind"] })
                }
                className="field"
              >
                <option value="">{t.reminds.never}</option>
                {REMINDS.filter(
                  (m) => !form.allDay || m === 0 || m === 1440,
                ).map((m) => (
                  <option key={m} value={m}>
                    {(form.allDay ? t.remindsAllDay : t.reminds)[m as 0 | 1440]}
                  </option>
                ))}
              </select>
            </label>
            {(!series || scope !== "one") && (
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="label">{t.repeat}</span>
                  <select
                    value={form.repeat}
                    onChange={(e) =>
                      set({ repeat: e.target.value as EventForm["repeat"] })
                    }
                    className="field"
                  >
                    {/* All days of a series cannot turn into one without a word. */}
                    {(!series || scope !== "all") && (
                      <option value="">{t.repeats.never}</option>
                    )}
                    {REPEATS.map((id) => (
                      <option key={id} value={id}>
                        {t.repeats[id]}
                      </option>
                    ))}
                  </select>
                </label>
                {form.repeat && (
                  <label>
                    <span className="label">{t.until}</span>
                    <input
                      type="date"
                      value={form.until}
                      onChange={(e) => {
                        setUntilTouched(true);
                        set({ until: e.target.value });
                      }}
                      className="field"
                    />
                  </label>
                )}
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {item.kind !== "new" && (
            <span className="mr-auto">
              <DeleteButton
                name={form.title}
                warning={
                  item.kind === "task"
                    ? ui.remove.task
                    : !series
                      ? t.deleteEvent
                      : t.deleteSeries[scope]
                }
                onDelete={remove}
              />
            </span>
          )}
          <button type="button" onClick={props.onClose} className="btn">
            {ui.remove.cancel}
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {t.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Two options side by side; native radios, so arrows work. */
export function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className="inline-flex gap-1 rounded-[0.875rem] border border-border p-1"
    >
      {props.options.map(([id, text]) => (
        <label
          key={id}
          className="cursor-pointer rounded-md px-3 py-1.5 text-text-muted transition-colors duration-150 hover:text-text has-checked:bg-text/12 has-checked:text-text has-focus-visible:outline-2"
        >
          <input
            type="radio"
            name={props.label}
            className="sr-only"
            checked={props.value === id}
            onChange={() => props.onChange(id)}
          />
          {text}
        </label>
      ))}
    </div>
  );
}
