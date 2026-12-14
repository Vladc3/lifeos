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
  OR EXISTS (SELECT 1 FROM categories WHERE monthly_budget > 0)
  OR EXISTS (SELECT 1 FROM settings WHERE key = 'monthly_budget' AND CAST(value AS INTEGER) > 0)
  AS used`;

/**
 * ONB-01 (R2): the wizard only when onboarding_done is missing and the DB is
 * empty. A used DB without the key gets it silently, so it never asks later.
 */
export async function shouldOnboard(db: Db): Promise<boolean> {
  if (await getSetting(db, "onboarding_done")) return false;
  const [row] = await db.select<{ used: number }[]>(USED);
  if (!row?.used) return true;
  await setSetting(db, "onboarding_done", "1");
  return false;
}
