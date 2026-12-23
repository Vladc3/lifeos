import { invoke } from "@tauri-apps/api/core";
import { join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { exportBackup } from "../../db/backup";
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { todayLocal } from "../../lib/dates";
import { backupFileName } from "../../lib/system";

const t = cs.backup;

const refusal = (code: unknown) =>
  t.refusal[code as keyof typeof t.refusal] ?? t.refusal.failed;

/**
 * NFR-05: export to a chosen folder, restore from a chosen file. Without a DB
 * (it does not open) only the restore is left, right when it is needed most.
 */
export function BackupSettings({ db }: { db: Db | null }) {
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(
    action: () => Promise<void>,
    error: (e: unknown) => string,
  ) {
    setMessage(null);
    setBusy(true);
    try {
      await action();
    } catch (cause) {
      setMessage({ text: error(cause), failed: true });
    }
    setBusy(false);
  }

  const save = (db: Db) =>
    run(
      async () => {
        const folder = await open({ directory: true, title: t.exportTitle });
        if (!folder) return;
        const now = new Date();
        const path = await join(
          folder,
          backupFileName(todayLocal(now), now.toTimeString().slice(0, 8)),
        );
        await exportBackup(db, path);
        setMessage({ text: t.exported(path), failed: false });
      },
      () => t.exportError,
    );

  const choose = () =>
    run(async () => {
      setChosen(
        await open({
          title: t.restoreTitle,
          filters: [{ name: t.fileType, extensions: ["db"] }],
        }),
      );
    }, refusal);

  const restore = (path: string) =>
    run(async () => {
      setChosen(null);
      await invoke("restore_backup", { path }); // the app restarts
    }, refusal);

  return (
    <section aria-labelledby="backup-heading" className="panel space-y-3">
      <h2 id="backup-heading" className="label">
        {t.heading}
      </h2>
      <div className="flex flex-wrap gap-3">
        {db && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void save(db)}
          >
            {t.export}
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void choose()}
        >
          {t.restore}
        </button>
      </div>
      {chosen && (
        <div
          role="alert"
          className="space-y-3 rounded-md border border-warning p-4"
        >
          <p className="break-words">{t.confirm(chosen)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void restore(chosen)}
            >
              {t.confirmButton}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setChosen(null)}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}
      {message && (
        <p
          role={message.failed ? "alert" : "status"}
          className={`break-words ${message.failed ? "text-danger" : "text-success"}`}
        >
          {message.text}
        </p>
      )}
      <p className="text-sm text-text-muted">{t.hint}</p>
    </section>
  );
}
