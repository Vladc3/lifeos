import { getSetting, setSetting } from "./settings";
import type { Db } from "./types";

export interface AvailableUpdate {
  version: string;
  installable: boolean; // false = the user downloads it from GitHub (plan U7)
}

export async function updateCheckOn(db: Db): Promise<boolean> {
  return (await getSetting(db, "update_check")) !== "0"; // on by default
}

/** SYS-04: asks at most once a day. The day counts only after a check that worked. */
export async function checkOnceADay(
  db: Db,
  today: string,
  check: () => Promise<AvailableUpdate | null>,
): Promise<AvailableUpdate | null> {
  if (!(await updateCheckOn(db))) return null;
  if ((await getSetting(db, "update_checked_on")) === today) return null;
  const update = await check();
  await setSetting(db, "update_checked_on", today);
  return update;
}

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
