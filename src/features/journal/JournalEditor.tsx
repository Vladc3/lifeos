import { useCallback, useEffect, useRef, useState } from "react";
import { getEntry, saveEntry, type JournalText } from "../../db/journal";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { queued } from "./queue";
import { DeleteButton } from "../DeleteButton";

const t = ui.journal;
const EMPTY: JournalText = { text: "", mood: null, energy: null };
const SAVE_DELAY = 500;

/**
 * DEN-01: the entry of one day, saved by itself. Give it `key={date}`: another
 * day is another editor, and the old one saves its last words when it leaves.
 */
export function JournalEditor(props: {
  db: Db;
  date: string;
  rows: number;
  onSaved?: () => void;
}) {
  const { db, date, onSaved } = props;
  // null = not read yet. Nothing can be typed before, or it would overwrite.
  const [entry, setEntry] = useState<JournalText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unsaved = useRef<JournalText | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let current = true;
    queued(() => getEntry(db, date)).then(
      (row) => current && setEntry(row ?? EMPTY),
      () => current && setError(ui.loadError),
    );
    return () => {
      current = false;
    };
  }, [db, date]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const next = unsaved.current;
    if (!next) return;
    unsaved.current = null;
    queued(() => saveEntry(db, date, next)).then(
      () => {
        setError(null);
        onSaved?.();
      },
      () => {
        // Kept for the next flush, unless something newer waits already.
        unsaved.current ??= next;
        setError(ui.saveError);
      },
    );
  }, [db, date, onSaved]);
  // Leaving the module or the day must not lose the last words.
  useEffect(() => flush, [flush]);

  function edit(change: Partial<JournalText>) {
    const next = { ...EMPTY, ...entry, ...change };
    setEntry(next);
    unsaved.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }

  return (
    <div className="space-y-4">
      {entry && (
        <>
          <textarea
            aria-label={t.text}
            placeholder={t.placeholder}
            rows={props.rows}
            value={entry.text}
            onChange={(event) => edit({ text: event.target.value })}
            onBlur={flush}
            className="field mt-0 resize-y"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Level
              name={t.mood}
              words={t.moods}
              value={entry.mood}
              onChange={(mood) => edit({ mood })}
            />
            <Level
              name={t.energy}
              words={t.energies}
              value={entry.energy}
              onChange={(energy) => edit({ energy })}
            />
          </div>
          <div className="flex min-h-10 items-center justify-between gap-3">
            <p className="text-sm text-text-muted">{t.autosave}</p>
            {(entry.text || entry.mood || entry.energy) && (
              <DeleteButton
                name={date}
                title={ui.remove.entryTitle}
                warning={ui.remove.entry}
                onDelete={() => {
                  edit(EMPTY); // an empty entry is deleted by saveEntry
                  flush();
                  return Promise.resolve();
                }}
              />
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** 1–5 with a word for each; a click on the chosen one clears it. */
function Level(props: {
  name: string;
  words: readonly string[];
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const { name, words, value } = props;
  return (
    <div role="group" aria-label={name}>
      <p className="label mb-1 flex justify-between gap-2">
        <span>{name}</span>
        {value !== null && (
          <span className="text-text">{words[value - 1]}</span>
        )}
      </p>
      <div className="flex gap-1">
        {words.map((word, i) => {
          const level = i + 1;
          const look =
            level === value
              ? "bg-text font-medium text-bg"
              : value !== null && level < value
                ? "bg-text/20"
                : "bg-text/5 text-text-muted hover:bg-text/12";
          return (
            <button
              key={word}
              type="button"
              title={word}
              aria-label={t.level(name, level, word)}
              aria-pressed={level === value}
              onClick={() => props.onChange(level === value ? null : level)}
              className={`h-9 flex-1 rounded-md text-sm transition-colors duration-150 ${look}`}
            >
              {level}
            </button>
          );
        })}
      </div>
    </div>
  );
}
