import { useEffect, useState, type FormEvent } from "react";
import {
  addTask,
  carryOver,
  deleteTask,
  listTasks,
  listUndone,
  setTaskDone,
  updateTask,
  type DailyTask,
} from "../../db/dailyTasks";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { formatDate } from "../../lib/dates";
import { DeleteButton } from "../DeleteButton";

const t = ui.today;

/** DNE-01: up to 3 tasks today, undone ones of the days before wait under them. */
export function TasksCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
}) {
  const { db, today, dataVersion } = props;
  const [tasks, setTasks] = useState<DailyTask[] | null>(null);
  const [leftover, setLeftover] = useState<DailyTask[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    Promise.all([listTasks(db, today), listUndone(db, today)]).then(
      ([list, undone]) => {
        if (!current) return;
        setTasks(list);
        setLeftover(undone);
      },
      () => current && setError(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, today, dataVersion, version]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch {
      setError(ui.saveError);
    }
    setVersion((v) => v + 1);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const title = draft.trim();
    if (title.length < 1 || title.length > 80) {
      setError(t.taskError);
      return;
    }
    void run(async () => {
      if ((await addTask(db, today, title)) === "full") setError(t.tasksFull);
      else setDraft("");
    });
  }

  const full = (tasks?.length ?? 0) >= 3;

  const leftoverRow = (task: DailyTask) => (
    <li
      key={task.id}
      className="row -mx-2 flex items-center gap-2 rounded-md px-2 py-1"
    >
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={false}
          onChange={() => void run(() => setTaskDone(db, task.id, true))}
        />
        <span className="min-w-0 break-words">
          {task.title}
          <span className="block text-text-muted">{formatDate(task.date)}</span>
        </span>
      </label>
      {!full && (
        <button
          type="button"
          className="btn"
          aria-label={`${t.toToday}: ${task.title}`}
          onClick={() =>
            void run(() =>
              updateTask(db, task.id, { title: task.title, date: today }),
            )
          }
        >
          {t.toToday}
        </button>
      )}
      <DeleteButton
        name={task.title}
        icon="✕"
        className="btn btn-ghost btn-icon quiet"
        warning={ui.remove.taskOld}
        onDelete={() => run(() => deleteTask(db, task.id))}
      />
    </li>
  );

  return (
    <section aria-labelledby="tasks-heading" className="panel">
      <h2 id="tasks-heading" className="label">
        {t.tasks}
      </h2>
      {tasks && tasks.length === 0 && (
        <p className="mt-1 text-text-muted">{t.noTasks}</p>
      )}
      <ul className="mt-2">
        {tasks?.map((task) => (
          <li
            key={task.id}
            className="row -mx-2 flex items-center gap-2 rounded-md px-2 py-1"
          >
            <label className="flex flex-1 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={task.done === 1}
                onChange={(e) =>
                  void run(() => setTaskDone(db, task.id, e.target.checked))
                }
              />
              <span
                className={`decoration-text-muted transition-colors duration-200 ${task.done ? "text-text-muted line-through" : ""}`}
              >
                {task.title}
              </span>
            </label>
            <DeleteButton
              name={task.title}
              icon="✕"
              className="btn btn-ghost btn-icon quiet"
              warning={ui.remove.task}
              onDelete={() => run(() => deleteTask(db, task.id))}
            />
          </li>
        ))}
      </ul>
      {leftover.length > 0 && (
        <div className="mt-4 text-sm">
          <div className="flex min-h-9 items-center justify-between gap-2">
            <h3 className="label">{t.leftover}</h3>
            {!full && leftover.length > 1 && (
              <button
                type="button"
                className="btn"
                onClick={() => void run(() => carryOver(db, today))}
              >
                {t.carryOverButton}
              </button>
            )}
          </div>
          <ul>{leftover.slice(0, 3).map(leftoverRow)}</ul>
          {leftover.length > 3 && (
            <details>
              <summary className="cursor-pointer py-1 text-text-muted">
                {t.leftoverMore(leftover.length - 3)}
              </summary>
              <ul>{leftover.slice(3).map(leftoverRow)}</ul>
            </details>
          )}
        </div>
      )}
      {!full && (
        <form onSubmit={submit} className="mt-3 flex gap-2">
          <input
            aria-label={t.taskTitle}
            placeholder={t.taskTitle}
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            className="field mt-0 flex-1"
          />
          <button type="submit" className="btn">
            {t.addTask}
          </button>
        </form>
      )}
      {full && !error && (
        <p className="mt-3 text-sm text-text-muted">{t.tasksFull}</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
