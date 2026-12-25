import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { setTaskDone, updateTask } from "../../db/dailyTasks";
import { changeOneDay, updateEvent } from "../../db/events";
import { loadPlan } from "../../db/planner";
import { getSetting, setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import { undoableEvent, undoableTask } from "../../db/undo";
import { ui } from "../../i18n";
import {
  addDays,
  daysBetween,
  formatDay,
  formatMonth,
  formatWeek,
  isoWeekday,
  monthOf,
  shiftMonth,
} from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import {
  dayItems,
  monthGrid,
  weekDays,
  type DayItem,
  type FirstDay,
  type PlanData,
} from "../../lib/planner";
import { paymentDate } from "../../lib/recurring";
import { isUndoShortcut } from "../../lib/shortcuts";
import { timeText, useCalendarRange } from "../calendar";
import { ModuleIcon } from "../ModuleIcon";
import { Choice, ItemDialog, type DialogItem, type Undo } from "./ItemDialog";

const t = ui.planner;
const IN_CELL = 3; // items a day of the month shows, the rest is in the panel

type View = "month" | "week";

/** KAL-03: a month or a week of everything planned, and the chosen day beside it. */
export function PlannerScreen(props: {
  db: Db;
  today: string;
  dataVersion: number;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, today, dataVersion, moneyHidden } = props;
  const [view, setView] = useState<View>("month");
  const [selected, setDay] = useState(today);
  const [first, setFirst] = useState<FirstDay>(1);
  const [plan, setPlan] = useState<Omit<PlanData, "external"> | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  /** Another day: what was said about the last change is over. */
  function setSelected(date: string) {
    setDay(date);
    setNotice(null);
    setError(null);
  }
  const [dialog, setDialog] = useState<{
    item: DialogItem;
    date: string;
  } | null>(null);

  useEffect(() => {
    getSetting(db, "week_first_day").then(
      (saved) => setFirst(saved === "7" ? 7 : 1),
      () => undefined,
    );
    getSetting(db, "planner_view").then(
      (saved) => saved === "week" && setView("week"),
      () => undefined,
    );
  }, [db]);

  const dates =
    view === "month"
      ? monthGrid(monthOf(selected), first)
      : weekDays(selected, first);
  const from = dates[0];
  const to = dates[dates.length - 1];

  useEffect(() => {
    let current = true;
    loadPlan(db, from, to, today, moneyHidden).then(
      (data) => current && setPlan(data),
      () => current && setError(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, from, to, today, moneyHidden, dataVersion, version]);

  const external = useCalendarRange(from, to, dataVersion);
  const itemsOn = (date: string) =>
    plan ? dayItems(date, { ...plan, external: external?.days ?? {} }) : [];

  /** Every change ends with a reload, also a refused one. */
  async function run(action: () => Promise<unknown>) {
    setError(null);
    setNotice(null);
    try {
      const text = await action();
      setNotice(typeof text === "string" ? text : null);
    } catch (cause) {
      setError(cause instanceof Full ? ui.today.tasksFull : ui.saveError);
    }
    setVersion((v) => v + 1);
  }

  function takeBack({ back }: Undo) {
    setUndo(null);
    void run(async () => {
      if ((await back()) === "full") throw new Full();
      return t.undone;
    });
  }

  const move = (item: DayItem, date: string, target: string) => {
    const movable = item.kind === "task" || item.kind === "event";
    if (movable) setDay(target);
    return run(async () => {
      if (!movable) return item.kind === "external" ? t.fixedAdded : t.fixed;
      if (item.kind === "task") {
        const { id, title } = item.task;
        const back = await undoableTask(db, item.task, async () => {
          if ((await updateTask(db, id, { title, date: target })) === "full")
            throw new Full();
        });
        setUndo({ text: t.moved, back });
      } else if (item.kind === "event") {
        // By its end after midnight it can be held on the day after it starts.
        const to = addDays(item.on, daysBetween(date, target));
        const { event, on } = item;
        const change = { ...event, date: to };
        const back = await undoableEvent(db, event, () =>
          event.repeat
            ? changeOneDay(db, event, on, change)
            : updateEvent(db, event, on, change),
        );
        setUndo({ text: event.repeat ? t.movedOne : t.moved, back });
      }
    });
  };
  const drag = useDrag((item, date, target) => void move(item, date, target));

  const open = (item: DayItem, date: string) => {
    if (item.kind === "event") setDialog({ item, date: item.on });
    else if (item.kind === "task") setDialog({ item, date });
    else {
      setSelected(date);
      setNotice(item.kind === "external" ? t.fixedAdded : t.fixed);
    }
  };
  const add = (date: string) => {
    setSelected(date);
    setDialog({ item: { kind: "new" }, date });
  };

  const step = (by: -1 | 1) =>
    setSelected(
      view === "week"
        ? addDays(selected, 7 * by)
        : paymentDate(
            shiftMonth(monthOf(selected), by),
            Number(selected.slice(8)),
          ),
    );

  // One Tab stop for the whole grid, arrows go through the days.
  const grid = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (!byKey.current) return;
    byKey.current = false;
    grid.current
      ?.querySelector<HTMLElement>(`[data-date="${selected}"] [data-day]`)
      ?.focus();
  }, [selected]);
  function onKeyDown(event: KeyboardEvent) {
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      event.key
    ];
    if (!days || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    byKey.current = true;
    setSelected(addDays(selected, days));
  }

  const chosen = itemsOn(selected);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1">
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t.previous}
            onClick={() => step(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t.next}
            onClick={() => step(1)}
          >
            ›
          </button>
        </div>
        <h2 className="min-w-44 text-xl font-semibold" aria-live="polite">
          {view === "month" ? formatMonth(monthOf(selected)) : formatWeek(from)}
        </h2>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setSelected(today)}
        >
          {ui.modules.today}
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Choice
            label={t.view}
            value={view}
            options={[
              ["month", t.month],
              ["week", t.week],
            ]}
            onChange={(next) => {
              setView(next);
              setSetting(db, "planner_view", next).catch(() => undefined);
            }}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => add(selected)}
          >
            {t.add}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p role="status" className="text-sm text-text-muted empty:hidden">
        {notice ?? external?.note}
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_18rem]">
        <div className="list">
          <div className="grid grid-cols-7">
            {dates.slice(0, 7).map((date) => (
              <span key={date} className="label px-2 py-2">
                {ui.habits.weekdays[isoWeekday(date) - 1]}
              </span>
            ))}
          </div>
          <div
            ref={grid}
            className="-mr-px -mb-px grid grid-cols-7"
            onKeyDown={onKeyDown}
          >
            {dates.map((date) => {
              const items = itemsOn(date);
              const shown =
                view === "week" || items.length <= IN_CELL
                  ? items
                  : items.slice(0, IN_CELL - 1);
              const outside =
                view === "month" && monthOf(date) !== monthOf(selected);
              return (
                <div
                  key={date}
                  data-date={date}
                  onClick={() => setSelected(date)}
                  className={`row @container min-w-0 cursor-pointer border-r border-b border-border p-1.5 ${view === "week" ? "min-h-96" : "min-h-24"} ${drag.over === date ? "bg-text/10" : date === selected ? "bg-text/6" : ""}`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <button
                      type="button"
                      data-day
                      tabIndex={date === selected ? 0 : -1}
                      aria-label={formatDay(date)}
                      aria-pressed={date === selected}
                      aria-current={date === today ? "date" : undefined}
                      className={`grid size-6 place-items-center rounded-full text-sm ${date === today ? "bg-text font-semibold text-bg" : outside ? "text-text-muted opacity-60" : date === selected ? "text-text" : "text-text-muted"}`}
                    >
                      {Number(date.slice(8))}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={t.addOn(formatDay(date))}
                      onClick={(e) => {
                        e.stopPropagation();
                        add(date);
                      }}
                      className="quiet grid size-6 place-items-center rounded-md text-text-muted hover:bg-text/12 hover:text-text"
                    >
                      +
                    </button>
                  </div>
                  <ul className={`space-y-1 ${outside ? "opacity-60" : ""}`}>
                    {shown.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          tabIndex={-1} // the panel of the day has them too
                          title={
                            "start" in item
                              ? `${timeText(item)} ${item.title}`
                              : item.title
                          }
                          onPointerDown={(e) => drag.start(e, item, date)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!drag.justMoved()) open(item, date);
                          }}
                          className={`flex w-full gap-x-1 rounded-sm px-1.5 py-0.5 text-left text-xs select-none ${view === "week" ? `items-start ${"start" in item ? "flex-col" : ""}` : "items-center"} ${look(item)}`}
                        >
                          <Mark item={item} />
                          {"start" in item && item.start && (
                            <span
                              className={`shrink-0 text-text-muted ${view === "month" ? "hidden @[8rem]:inline" : ""}`}
                            >
                              {item.start}
                            </span>
                          )}
                          <span
                            className={`min-w-0 ${view === "week" ? "break-words" : "truncate"}`}
                          >
                            {item.title || ui.calendar.untitled}
                          </span>
                        </button>
                      </li>
                    ))}
                    {shown.length < items.length && (
                      <li className="px-1.5 text-xs text-text-muted">
                        {t.more(items.length - shown.length)}
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
        <section aria-labelledby="planner-day" className="panel space-y-3">
          <h2 id="planner-day" className="font-semibold">
            {formatDay(selected)}
          </h2>
          {plan && chosen.length === 0 && (
            <p className="text-text-muted">{ui.calendar.nothing}</p>
          )}
          <ul className="space-y-1">
            {chosen.map((item) => (
              <DayRow
                key={item.key}
                item={item}
                onOpen={() => !drag.justMoved() && open(item, selected)}
                onDrag={(e) => drag.start(e, item, selected)}
                onDone={(id, done) => void run(() => setTaskDone(db, id, done))}
              />
            ))}
          </ul>
          <p className="text-sm text-text-muted">{t.hint}</p>
        </section>
      </div>
      {drag.ghost}
      {undo && (
        <UndoToast
          undo={undo}
          onUndo={() => takeBack(undo)}
          onEnd={() => setUndo(null)}
        />
      )}
      {dialog && (
        <ItemDialog
          db={db}
          item={dialog.item}
          date={dialog.date}
          onClose={() => setDialog(null)}
          onSaved={(date, undo) => {
            setDialog(null);
            setSelected(date);
            setUndo(undo);
            void run(async () => undefined);
          }}
        />
      )}
    </div>
  );
}

/** SYS-07: ten seconds to change one's mind, also with Ctrl+Z. */
function UndoToast(props: {
  undo: Undo;
  onUndo: () => void;
  onEnd: () => void;
}) {
  const { undo } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    const end = setTimeout(() => latest.current.onEnd(), 10_000);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isUndoShortcut(event)) return;
      if (document.querySelector("dialog[open]")) return; // a text field there
      event.preventDefault();
      latest.current.onUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(end);
      window.removeEventListener("keydown", onKey);
    };
  }, [undo]);
  return (
    <div
      role="status"
      className="panel fixed top-auto bottom-5 left-1/2 z-20 flex max-w-[calc(100vw-2.5rem)] -translate-x-1/2 items-center gap-4 py-3 [--pane:#0c0f13]"
    >
      <span>{undo.text}</span>
      <button type="button" className="btn" onClick={props.onUndo}>
        {t.undo}
      </button>
    </div>
  );
}

class Full extends Error {}

/** What kind it is must not depend on colour alone, so each has its own mark. */
function look(item: DayItem): string {
  if (item.kind === "event") return "bg-text/14 hover:bg-text/20";
  if (item.kind === "external") return "border border-border hover:bg-text/8";
  const done = item.kind === "task" && item.task.done;
  return `hover:bg-text/8 ${done ? "text-text-muted line-through" : ""}`;
}

function Mark({ item }: { item: DayItem }) {
  if (item.kind === "task")
    return (
      <span
        aria-hidden
        className={`size-3 shrink-0 rounded-[0.2rem] border ${item.task.done ? "border-transparent bg-success" : "border-text/40"}`}
      />
    );
  if (item.kind === "goal" || item.kind === "payment")
    return (
      <span aria-hidden className="shrink-0 text-text-muted [&_svg]:size-3.5">
        <ModuleIcon module={item.kind === "goal" ? "goals" : "finance"} />
      </span>
    );
  return null;
}

function DayRow(props: {
  item: DayItem;
  onOpen: () => void;
  onDrag: (event: PointerEvent) => void;
  onDone: (id: number, done: boolean) => void;
}) {
  const { item } = props;
  const title = item.title || ui.calendar.untitled;
  const about =
    item.kind === "goal"
      ? t.goal
      : item.kind === "payment"
        ? `${t.payment} · ${item.payment.kind === "income" ? "+" : "−"}${formatMoney(item.payment.amount)}`
        : item.kind === "task"
          ? null
          : `${timeText(item)}${item.kind === "external" ? ` · ${t.added}` : item.event.repeat ? ` · ${t.repeats[item.event.repeat]}` : ""}`;
  const text = (
    <>
      <span
        className={`block break-words ${item.kind === "task" && item.task.done ? "text-text-muted line-through" : ""}`}
      >
        {title}
      </span>
      {about && <span className="block text-sm text-text-muted">{about}</span>}
    </>
  );
  return (
    <li
      className="row -mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 select-none"
      onPointerDown={props.onDrag}
    >
      {item.kind === "task" && (
        <input
          type="checkbox"
          aria-label={title}
          checked={item.task.done === 1}
          onChange={(e) => props.onDone(item.task.id, e.target.checked)}
        />
      )}
      {item.kind === "event" || item.kind === "task" ? (
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={props.onOpen}
        >
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
    </li>
  );
}

/**
 * Dragging an item to another day. With pointer events: the native drag and drop
 * is taken by Tauri on Windows (files dropped on the window).
 */
function useDrag(
  onDrop: (item: DayItem, date: string, target: string) => void,
) {
  const [state, setState] = useState<{
    title: string;
    x: number;
    y: number;
    over: string | null;
  } | null>(null);
  const moved = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function start(down: PointerEvent, item: DayItem, date: string) {
    moved.current = false;
    if (down.button !== 0 || down.pointerType === "touch") return;
    const dayAt = (e: globalThis.PointerEvent) =>
      document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-date]")?.dataset.date ?? null;
    const onMove = (e: globalThis.PointerEvent) => {
      const far = Math.hypot(
        e.clientX - down.clientX,
        e.clientY - down.clientY,
      );
      if (!moved.current && far < 5) return; // a click with a shaky hand
      moved.current = true;
      setState({
        title: item.title,
        x: e.clientX,
        y: e.clientY,
        over: dayAt(e),
      });
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", onKey);
      stop.current = null;
      setState(null);
      // The click that ends a drag comes right after this, any later one is real.
      setTimeout(() => (moved.current = false));
    };
    const onUp = (e: globalThis.PointerEvent) => {
      const target = moved.current ? dayAt(e) : null;
      end();
      if (target && target !== date) onDrop(item, date, target);
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && end();
    stop.current = end;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", onKey);
  }

  return {
    start,
    over: state?.over ?? null,
    justMoved: () => moved.current,
    ghost: state && (
      <div
        aria-hidden
        className="pointer-events-none fixed z-20 max-w-48 truncate rounded-md border border-border bg-surface px-2 py-1 text-sm shadow-lg"
        style={{ left: state.x + 10, top: state.y + 10 }}
      >
        {state.title}
      </div>
    ),
  };
}
