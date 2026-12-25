import { ui } from "../i18n";
import { claim, deleteSetting, getSetting, setSetting } from "./settings";
import type { Db } from "./types";

export interface AvailableUpdate {
  version: string;
  installable: boolean; // false = the user downloads it from GitHub (plan U7)
}

export async function updateCheckOn(db: Db): Promise<boolean> {
  return (await getSetting(db, "update_check")) !== "0"; // on by default
}

/**
 * SYS-04: asks at most once a day. The day counts only after a check that worked.
 * SYS-06: a known update that is still waiting is asked for after every start,
 * otherwise a restart would hide it until tomorrow.
 */
export async function checkOnceADay(
  db: Db,
  today: string,
  check: () => Promise<AvailableUpdate | null>,
): Promise<AvailableUpdate | null> {
  if (!(await updateCheckOn(db))) return null;
  if (
    (await getSetting(db, "update_checked_on")) === today &&
    (await getSetting(db, "update_waiting")) === null
  )
    return null;
  const update = await check();
  await (update
    ? setSetting(db, "update_waiting", update.version)
    : deleteSetting(db, "update_waiting"));
  await setSetting(db, "update_checked_on", today);
  return update;
}

/** SYS-06: a system notification about a version comes only once. */
export const notifyOnce = (db: Db, version: string) =>
  claim(db, "update_notified", version);

/** SYS-06: what is new, once after an update. */
export const newsFor = async (db: Db, version: string) =>
  ui.news.version === version &&
  (await getSetting(db, "news_seen")) !== version;

export const seenVersion = (db: Db, version: string) =>
  setSetting(db, "news_seen", version);

/** A newer version may migrate the DB for good, so nothing installs without a backup. */
export async function installWithBackup(
  backup: () => Promise<void>,
  install: () => Promise<void>,
): Promise<"backup" | "install" | null> {
  try {
    await backup();
  } catch (error) {
    console.error(error);
    return "backup";
  }
  try {
    await install();
  } catch (error) {
    console.error(error);
    return "install";
  }
  return null;
}
