import { describe, expect, it, vi } from "vitest";
import { getSetting, setSetting } from "./settings";
import { createTestDb } from "./testDb";
import { checkOnceADay, installWithBackup } from "./updates";

const update = { version: "1.2.0", installable: true };

describe("SYS-04 the automatic check", () => {
  it("asks once a day and reports the update", async () => {
    const db = createTestDb();
    const check = vi.fn().mockResolvedValue(update);
    expect(await checkOnceADay(db, "2026-12-23", check)).toEqual(update);
    expect(await checkOnceADay(db, "2026-12-23", check)).toBeNull();
    expect(check).toHaveBeenCalledTimes(1);
    expect(await checkOnceADay(db, "2026-12-24", check)).toEqual(update);
  });

  it("never connects when it is turned off", async () => {
    const db = createTestDb();
    await setSetting(db, "update_check", "0");
    const check = vi.fn();
    expect(await checkOnceADay(db, "2026-12-23", check)).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it("a failed check (offline) does not use up the day", async () => {
    const db = createTestDb();
    const offline = vi.fn().mockRejectedValue("offline");
    await expect(checkOnceADay(db, "2026-12-23", offline)).rejects.toBe(
      "offline",
    );
    expect(await getSetting(db, "update_checked_on")).toBeNull();
  });
});

describe("SYS-04 the installation", () => {
  it("backs the data up first", async () => {
    const steps: string[] = [];
    await installWithBackup(
      async () => void steps.push("backup"),
      async () => void steps.push("install"),
    );
    expect(steps).toEqual(["backup", "install"]);
  });

  it("does not start without a backup", async () => {
    const install = vi.fn();
    const result = await installWithBackup(
      () => Promise.reject(new Error("disk full")),
      install,
    );
    expect(result).toBe("backup");
    expect(install).not.toHaveBeenCalled();
  });

  it("reports a failed installation", async () => {
    const result = await installWithBackup(
      () => Promise.resolve(),
      () => Promise.reject(new Error("bad signature")),
    );
    expect(result).toBe("install");
  });
});
