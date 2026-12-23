import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { appConfigDir, join } from "@tauri-apps/api/path";
import { useEffect, useState } from "react";
import { exportBackup } from "../db/backup";
import { setSetting } from "../db/settings";
import type { Db } from "../db/types";
import {
  checkOnceADay,
  installWithBackup,
  updateCheckOn,
  type AvailableUpdate,
} from "../db/updates";
import { cs } from "../i18n/cs";
import { todayLocal } from "../lib/dates";
import { updateBackupName } from "../lib/system";

const t = cs.update;

const check = () => invoke<AvailableUpdate | null>("check_update");

async function backup(db: Db) {
  const now = new Date();
  const name = updateBackupName(
    await getVersion(),
    todayLocal(now),
    now.toTimeString().slice(0, 8),
  );
  await exportBackup(db, await join(await appConfigDir(), name));
}

export interface Updates {
  update: AvailableUpdate | null;
  busy: "checking" | "installing" | null;
  message: string | null; // the result of the last manual check or a failure
  hidden: boolean; // "Později" hides the banner, not the settings
  hide: () => void;
  checkNow: () => Promise<void>;
  install: () => Promise<void>;
}

/** SYS-04: one state for the banner and for Settings. */
export function useUpdates(db: Db, today: string): Updates {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [busy, setBusy] = useState<Updates["busy"]>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  // The app lives in the tray for days, so a new day checks too, not only a start.
  useEffect(() => {
    checkOnceADay(db, today, check).then(
      (found) => {
        if (!found) return;
        setUpdate(found);
        setHidden(false);
      },
      () => undefined, // offline: silent, the next start tries again (plan U3)
    );
  }, [db, today]);

  return {
    update,
    busy,
    message,
    hidden,
    hide: () => setHidden(true),
    async checkNow() {
      setBusy("checking");
      setMessage(null);
      try {
        const found = await check();
        setUpdate(found);
        setHidden(false);
        if (!found) setMessage(t.current);
      } catch {
        setMessage(t.checkError);
      }
      setBusy(null);
    },
    async install() {
      setBusy("installing");
      setMessage(null);
      const failed = await installWithBackup(
        () => backup(db),
        () => invoke("install_update"),
      );
      if (!failed) return; // the app is restarting
      setMessage(t.failed[failed]);
      setBusy(null);
    },
  };
}

function Offer({ updates }: { updates: Updates }) {
  const { update, busy } = updates;
  if (!update) return null;
  if (!update.installable)
    return <p className="text-sm text-text-muted select-text">{t.manual}</p>;
  return (
    <button
      type="button"
      className="btn btn-primary"
      disabled={busy !== null}
      onClick={() => void updates.install()}
    >
      {busy === "installing" ? t.installing : t.install}
    </button>
  );
}

export function UpdateBanner({ updates }: { updates: Updates }) {
  if (!updates.update || updates.hidden) return null;
  return (
    <section
      aria-label={t.heading}
      className="panel mb-6 flex flex-wrap items-center gap-x-4 gap-y-2"
    >
      <div className="min-w-0 flex-1" role="status">
        <p className="font-semibold">{t.available(updates.update.version)}</p>
        {updates.message && (
          <p className="text-sm text-danger">{updates.message}</p>
        )}
      </div>
      <Offer updates={updates} />
      <button
        type="button"
        className="btn btn-ghost"
        disabled={updates.busy === "installing"}
        onClick={updates.hide}
      >
        {t.later}
      </button>
    </section>
  );
}

/** Settings → Systém. A development build has no updater and shows nothing. */
export function UpdateSettings({ db, updates }: { db: Db; updates: Updates }) {
  const [version, setVersion] = useState<string | null>(null);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    invoke<boolean>("update_supported")
      .then(async (supported) => {
        if (!supported) return;
        setAuto(await updateCheckOn(db));
        setVersion(await getVersion());
      })
      .catch(() => undefined); // not in Tauri
  }, [db]);

  async function toggle(next: boolean) {
    setFailed(false);
    try {
      await setSetting(db, "update_check", next ? "1" : "0");
      setAuto(next);
    } catch {
      setFailed(true);
    }
  }

  if (!version || auto === null) return null;
  return (
    <section aria-labelledby="update-heading" className="panel space-y-3">
      <h2 id="update-heading" className="label">
        {t.heading}
      </h2>
      <p>{t.version(version)}</p>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={auto}
          onChange={(event) => void toggle(event.target.checked)}
        />
        {t.auto}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          disabled={updates.busy !== null}
          onClick={() => void updates.checkNow()}
        >
          {updates.busy === "checking" ? t.checking : t.check}
        </button>
        <Offer updates={updates} />
      </div>
      <p role="status" className="text-sm">
        {failed
          ? cs.saveError
          : (updates.message ??
            (updates.update && t.available(updates.update.version)))}
      </p>
      <p className="text-sm text-text-muted">{t.hint}</p>
    </section>
  );
}
