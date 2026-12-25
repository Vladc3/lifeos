import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { exportBackup } from "../db/backup";
import { getSetting } from "../db/settings";
import type { Db } from "../db/types";
import { todayLocal } from "../lib/dates";

const AGAIN = 60 * 60 * 1000; // after a failure, e.g. a full disk

/** NFR-05: one copy a day, also from an app that only sits in the tray. */
export function useAutoBackup(db: Db | null) {
  useEffect(() => {
    if (!db) return;
    let done = "";
    let tried = 0;
    async function run(db: Db) {
      const day = todayLocal(new Date());
      if (done === day || Date.now() - tried < AGAIN) return;
      tried = Date.now();
      try {
        if (!(await getSetting(db, "onboarding_done"))) {
          tried = 0; // nothing to save before the wizard ends
          return;
        }
        const path = await invoke<string | null>("auto_backup_start", { day });
        if (path) {
          await exportBackup(db, path);
          await invoke("auto_backup_finish", { day });
        }
        done = day;
      } catch (cause) {
        console.error(cause); // Settings show the day of the last good one
      }
    }
    void run(db);
    const stop = listen("checkin-tick", () => void run(db));
    return () =>
      void stop.then(
        (fn) => fn(),
        () => undefined, // not in Tauri
      );
  }, [db]);
}
