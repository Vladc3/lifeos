import { useCallback, useEffect, useState } from "react";
import { listEntries, type JournalEntry } from "../../db/journal";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { addDays, formatDay, isValidDate } from "../../lib/dates";
import { matchesSearch } from "../../lib/entries";
import { DayOverview } from "./DayOverview";
import { JournalEditor } from "./JournalEditor";
import { queued } from "./queue";

const t = ui.journal;

/** DEN-01 to DEN-03: written days on the left, the chosen day on the right. */
export function JournalScreen(props: {
  db: Db;
  today: string;
  dataVersion: number;
  moneyHidden: boolean; // FIN-16
}) {
  const { db, today, dataVersion } = props;
  const [picked, setPicked] = useState<string | null>(null); // null = today
  const date = picked ?? today;
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const saved = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let current = true;
    queued(() => listEntries(db)).then(
      (rows) => {
        if (!current) return;
        setEntries(rows);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [db, version, dataVersion]);

  const open = (day: string) => setPicked(day >= today ? null : day);
  const shown = (entries ?? []).filter((e) => matchesSearch(query, [e.text]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          aria-label={t.previousDay}
          onClick={() => open(addDays(date, -1))}
        >
          ‹
        </button>
        <h2 className="min-w-48 text-center text-2xl font-semibold">
          {formatDay(date)}
        </h2>
        <button
          type="button"
          className="btn"
          aria-label={t.nextDay}
          disabled={date >= today}
          onClick={() => open(addDays(date, 1))}
        >
          ›
        </button>
        {date !== today && (
          <button type="button" className="btn" onClick={() => open(today)}>
            {t.goToday}
          </button>
        )}
        <input
          type="date"
          aria-label={t.pickDay}
          value={date}
          max={today}
          onChange={(event) =>
            isValidDate(event.target.value) && open(event.target.value)
          }
          className="field mt-0 ml-auto w-auto"
        />
      </div>
      <div className="stagger grid items-start gap-4 lg:grid-cols-[17rem_1fr]">
        <div className="space-y-3">
          <input
            type="search"
            aria-label={t.search}
            placeholder={t.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="field mt-0"
          />
          {failed && (
            <p role="alert" className="text-danger">
              {ui.loadError}
            </p>
          )}
          {entries && shown.length === 0 && (
            <p className="text-text-muted">
              {entries.length === 0 ? t.noEntries : t.nothingFound}
            </p>
          )}
          {shown.length > 0 && (
            <ul className="list max-h-[calc(100vh-14rem-var(--bar))] overflow-auto">
              {shown.map((entry) => (
                <li key={entry.date}>
                  <button
                    type="button"
                    aria-current={entry.date === date ? "true" : undefined}
                    onClick={() => open(entry.date)}
                    className="block w-full px-4 py-3 text-left transition-colors duration-150 hover:bg-text/4 aria-[current=true]:bg-text/8"
                  >
                    <span className="flex justify-between gap-3 text-sm text-text-muted">
                      <span>{formatDay(entry.date)}</span>
                      {entry.mood && <span>{t.moods[entry.mood - 1]}</span>}
                    </span>
                    <span
                      className={`mt-0.5 line-clamp-2 ${entry.text ? "" : "text-text-muted"}`}
                    >
                      {entry.text || t.onlyLevels}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <section aria-label={t.text} className="panel">
            <JournalEditor
              key={date}
              db={db}
              date={date}
              rows={7}
              onSaved={saved}
            />
          </section>
          <DayOverview
            db={db}
            date={date}
            today={today}
            dataVersion={dataVersion}
            moneyHidden={props.moneyHidden}
          />
        </div>
      </div>
    </div>
  );
}
