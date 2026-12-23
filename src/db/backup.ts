import type { Db } from "./types";

/**
 * NFR-05: a consistent copy of the open database in one statement, so it needs
 * no transaction (PRD Q6). SQLite refuses a file that already has content.
 */
export async function exportBackup(db: Db, path: string): Promise<void> {
  await db.execute("VACUUM INTO $1", [path]);
}
