import type { Db } from "./types";

// SYS-05: deleting for good. The triggers in migration 0012 take the logs, pauses,
// deposits and runs along in the same statement.

export interface Archived {
  id: number;
  name: string;
  icon: string;
}

export async function deleteHabit(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM habits WHERE id = $1", [id]);
}

export async function deleteGoal(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM goals WHERE id = $1", [id]);
}

export async function deleteInvestment(db: Db, id: number): Promise<void> {
  await db.execute("DELETE FROM investments WHERE id = $1", [id]);
}

/** Past payments must stay payments: as plain expenses they would change CALC-10. */
export async function deleteRecurring(
  db: Db,
  id: number,
): Promise<"ok" | "in_use"> {
  const result = await db.execute(
    `DELETE FROM recurring WHERE id = $1
       AND NOT EXISTS (SELECT 1 FROM transactions WHERE recurring_id = $1)`,
    [id],
  );
  return result.rowsAffected > 0 ? "ok" : "in_use";
}

/** Like a category (FIN-03): only one that nothing uses, and never the last active one. */
export async function deleteAccount(
  db: Db,
  id: number,
): Promise<"ok" | "in_use" | "last"> {
  const uses = await db.select<unknown[]>(
    `SELECT 1 FROM transactions WHERE account_id = $1
     UNION ALL SELECT 1 FROM recurring WHERE account_id = $1
     UNION ALL SELECT 1 FROM transfers WHERE $1 IN (from_account_id, to_account_id)
     UNION ALL SELECT 1 FROM investment_deposits WHERE account_id = $1
     UNION ALL SELECT 1 FROM goal_deposits WHERE account_id = $1
     LIMIT 1`,
    [id],
  );
  if (uses.length > 0) return "in_use";
  const result = await db.execute(
    `DELETE FROM accounts WHERE id = $1 AND EXISTS (
       SELECT 1 FROM accounts WHERE archived_at IS NULL AND id <> $1)`,
    [id],
  );
  return result.rowsAffected > 0 ? "ok" : "last";
}

export function listArchivedGoals(db: Db): Promise<Archived[]> {
  return db.select<Archived[]>(
    "SELECT id, name, icon FROM goals WHERE archived_at IS NOT NULL ORDER BY name",
  );
}

export function listArchivedInvestments(db: Db): Promise<Archived[]> {
  return db.select<Archived[]>(
    "SELECT id, name, icon FROM investments WHERE archived_at IS NOT NULL ORDER BY name",
  );
}

/** Refused while the category of a limit goal is archived or no longer an expense (G9). */
export async function restoreGoal(
  db: Db,
  id: number,
): Promise<"ok" | "category"> {
  const result = await db.execute(
    `UPDATE goals SET archived_at = NULL WHERE id = $1 AND (category_id IS NULL
       OR category_id IN (SELECT id FROM categories
         WHERE archived_at IS NULL AND kind = 'expense'))`,
    [id],
  );
  return result.rowsAffected > 0 ? "ok" : "category";
}

export async function restoreInvestment(db: Db, id: number): Promise<void> {
  await db.execute("UPDATE investments SET archived_at = NULL WHERE id = $1", [
    id,
  ]);
}
