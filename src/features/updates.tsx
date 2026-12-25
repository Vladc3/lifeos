import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { appConfigDir, join } from "@tauri-apps/api/path";
import { useEffect, useState } from "react";
import { exportBackup } from "../db/backup";
import { setSetting } from "../db/settings";
import type { Db } from "../db/types";
import {
  checkOnceADay,
  installWithBackup,
  newsFor,
  notifyOnce,
  seenVersion,
  updateCheckOn,
  type AvailableUpdate,
} from "../db/updates";
import { ui } from "../i18n";
import { todayLocal } from "../lib/dates";
import { updateBackupName } from "../lib/system";
import { notify } from "./notify";

const AGAIN = 60 * 60 * 1000; // after a failed check (offline)

const t = ui.update;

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
  hidden: boolean; // "Později" hides the popup, not the settings
  hide: () => void;
  checkNow: () => Promise<void>;
  install: () => Promise<void>;
}

/** SYS-04: one state for the popup and for Settings. */
export function useUpdates(db: Db): Updates {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [busy, setBusy] = useState<Updates["busy"]>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  // The app lives in the tray for days, so a new day checks too, not only a start.
  // The tick comes from Rust: a hidden window gets no focus and draws nothing.
  useEffect(() => {
    let done = "";
    let tried = 0;
    async function run() {
      const today = todayLocal(new Date());
      if (done === today || Date.now() - tried < AGAIN) return;
      tried = Date.now();
      const found = await checkOnceADay(db, today, check);
      done = today;
      if (!found) return;
      setUpdate(found);
      setHidden(false);
      // SYS-06: who has the app open sees the popup, no need to say it twice.
      if (!document.hasFocus() && (await notifyOnce(db, found.version)))
        await notify({
          title: t.available(found.version),
          body: found.installable ? t.notice : t.manual,
        });
    }
    const quiet = () => void run().catch(() => undefined); // offline (plan U3)
    quiet();
    const stop = listen("checkin-tick", quiet);
    return () =>
      void stop.then(
        (fn) => fn(),
        () => undefined, // not in Tauri
      );
  }, [db]);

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

const popup =
  "panel fixed top-auto right-5 bottom-5 z-20 w-88 max-w-[calc(100vw-2.5rem)] space-y-3 [--pane:#0c0f13]";

/** SYS-06: a new version waits, in the corner of every screen. */
export function UpdatePopup({ updates }: { updates: Updates }) {
  if (!updates.update || updates.hidden) return null;
  return (
    <section aria-label={t.heading} className={popup}>
      <div role="status" className="space-y-1">
        <p className="font-semibold">{t.available(updates.update.version)}</p>
        {updates.message ? (
          <p className="text-sm text-danger">{updates.message}</p>
        ) : (
          updates.update.installable && (
            <p className="text-sm text-text-muted">{t.safe}</p>
          )
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Offer updates={updates} />
        <button
          type="button"
          className="btn btn-ghost"
          disabled={updates.busy === "installing"}
          onClick={updates.hide}
        >
          {t.later}
        </button>
      </div>
    </section>
  );
}

/** SYS-06: what is new, once after an update. Not for who has just started. */
export function NewsPopup({ db, fresh }: { db: Db; fresh: boolean }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    getVersion()
      .then(async (now) => {
        if (fresh) await seenVersion(db, now);
        else if (await newsFor(db, now)) setVersion(now);
      })
      .catch(() => undefined); // not in Tauri
  }, [db, fresh]);
  if (!version) return null;
  return (
    <section aria-labelledby="news-heading" className={popup}>
      <h2 id="news-heading" className="font-semibold">
        {ui.news.heading(version)}
      </h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {ui.news.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setVersion(null);
          seenVersion(db, version).catch(() => undefined); // shown again then
        }}
      >
        {ui.intro.gotIt}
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
          ? ui.saveError
          : (updates.message ??
            (updates.update && t.available(updates.update.version)))}
      </p>
      <p className="text-sm text-text-muted">{t.hint}</p>
    </section>
  );
}
