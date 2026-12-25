import { describe, expect, it, vi } from "vitest";
import { getSetting, setSetting } from "./settings";
import { createTestDb } from "./testDb";
import {
  checkOnceADay,
  installWithBackup,
  newsFor,
  notifyOnce,
  seenVersion,
} from "./updates";
import { ui } from "../i18n";
import pkg from "../../package.json";

const update = { version: "1.2.0", installable: true };

describe("SYS-04 the automatic check", () => {
  it("asks once a day and reports the update", async () => {
    const db = createTestDb();
    const none = vi.fn().mockResolvedValue(null);
    expect(await checkOnceADay(db, "2026-12-23", none)).toBeNull();
    expect(await checkOnceADay(db, "2026-12-23", none)).toBeNull();
    expect(none).toHaveBeenCalledTimes(1);
    const check = vi.fn().mockResolvedValue(update);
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

describe("SYS-06 the offer and the news", () => {
  it("a known update is offered again after a restart on the same day", async () => {
    const db = createTestDb();
    await checkOnceADay(db, "2026-12-23", async () => update);
    expect(await checkOnceADay(db, "2026-12-23", async () => update)).toEqual(
      update,
    );
    // installed: nothing newer, and the day is used up again
    const none = vi.fn().mockResolvedValue(null);
    expect(await checkOnceADay(db, "2026-12-23", none)).toBeNull();
    expect(await checkOnceADay(db, "2026-12-23", none)).toBeNull();
    expect(none).toHaveBeenCalledTimes(1);
  });

  it("the system notification comes once for a version", async () => {
    const db = createTestDb();
    expect(await notifyOnce(db, "1.2.0")).toBe(true);
    expect(await notifyOnce(db, "1.2.0")).toBe(false);
    expect(await notifyOnce(db, "1.3.0")).toBe(true);
  });

  it("the news of a version show once, and never without news", async () => {
    const db = createTestDb();
    const version = ui.news.version;
    expect(await newsFor(db, version)).toBe(true);
    await seenVersion(db, version);
    expect(await newsFor(db, version)).toBe(false);
    expect(await newsFor(db, "99.0.0")).toBe(false);
  });

  it("the news belong to the version being released", () => {
    expect(ui.news.version).toBe(pkg.version);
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
