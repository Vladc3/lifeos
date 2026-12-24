import { getSetting, setSetting } from "./settings";
import type { Db } from "./types";

// Plan F5, F11: anything the user already set up. Default categories
// (migration 0003) do not count, their limits do.
const USED = `SELECT
  EXISTS (SELECT 1 FROM transactions)
  OR EXISTS (SELECT 1 FROM recurring)
  OR EXISTS (SELECT 1 FROM habits)
  OR EXISTS (SELECT 1 FROM goals)
  OR EXISTS (SELECT 1 FROM investments)
  OR EXISTS (SELECT 1 FROM accounts WHERE opening_balance IS NOT NULL)
  OR EXISTS (SELECT 1 FROM transfers)
  OR EXISTS (SELECT 1 FROM journal_entries)
  OR EXISTS (SELECT 1 FROM events)
  OR EXISTS (SELECT 1 FROM categories WHERE monthly_budget > 0)
  OR EXISTS (SELECT 1 FROM settings WHERE key = 'monthly_budget' AND CAST(value AS INTEGER) > 0)
  AS used`;

export async function isUsed(db: Db): Promise<boolean> {
  const [row] = await db.select<{ used: number }[]>(USED);
  return Boolean(row?.used);
}

/**
 * ONB-01 (R2): the wizard only when onboarding_done is missing and the DB is
 * empty. A used DB without the key gets it silently, so it never asks later.
 * onboarding_started keeps a wizard left halfway coming back: its own steps
 * save data, which would otherwise look like a used DB (review).
 */
export async function shouldOnboard(db: Db): Promise<boolean> {
  if (await getSetting(db, "onboarding_done")) return false;
  if (await getSetting(db, "onboarding_started")) return true;
  if (!(await isUsed(db))) {
    await setSetting(db, "onboarding_started", "1");
    return true;
  }
  await setSetting(db, "onboarding_done", "1");
  return false;
}
