/// <reference types="node" />
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { exportBackup } from "./backup";
import { setSetting } from "./settings";
import { createTestDb } from "./testDb";

const folder = () => mkdtempSync(join(tmpdir(), "life-os-"));

it("NFR-05: the export is a complete database of its own", async () => {
  const db = createTestDb();
  await setSetting(db, "monthly_budget", "1500000");
  const path = join(folder(), "záloha 'x'.db"); // the path is a parameter too (NFR-07)
  await exportBackup(db, path);
  await setSetting(db, "monthly_budget", "1"); // later changes stay out

  const copy = new DatabaseSync(path, { readOnly: true });
  expect(
    copy
      .prepare("SELECT value FROM settings WHERE key = 'monthly_budget'")
      .get(),
  ).toEqual({ value: "1500000" });
  expect(copy.prepare("SELECT count(*) AS n FROM categories").get()).toEqual({
    n: 12,
  });
  copy.close();
});

it("NFR-05: never overwrites an existing backup", async () => {
  const db = createTestDb();
  const path = join(folder(), "backup.db");
  await exportBackup(db, path);
  const before = readFileSync(path);
  await setSetting(db, "monthly_budget", "1");
  await expect(exportBackup(db, path)).rejects.toThrow();
  expect(readFileSync(path).equals(before)).toBe(true);
});
