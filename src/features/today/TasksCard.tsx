import { useEffect, useState, type FormEvent } from "react";
import {
  addTask,
  carryOver,
  deleteTask,
  listTasks,
  listUndone,
  setTaskDone,
  type DailyTask,
} from "../../db/dailyTasks";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { DeleteButton } from "../DeleteButton";

const t = ui.today;

/** DNE-01: up to 3 tasks today, undone ones of the last two weeks move with one click. */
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
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-text-muted">
            {t.carryOver(leftover.map((task) => task.title).join(", "))}
          </span>
          {!full && (
            <button
              type="button"
              className="btn"
              onClick={() => void run(() => carryOver(db, today))}
            >
              {t.carryOverButton}
            </button>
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
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
