import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from "../i18n/defaults";
import { LANGUAGES } from "../i18n";
import { applyLanguage, loadLocale } from "./locale";
import { shouldOnboard } from "./onboarding";
import { getSetting, setSetting } from "./settings";
import { createTestDb } from "./testDb";
import type { Db } from "./types";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const names = async (table: "categories" | "accounts") =>
  (
    await db.select<{ name: string }[]>(`SELECT name FROM ${table} ORDER BY id`)
  ).map((row) => row.name);

describe("loadLocale (NFR-09)", () => {
  it("a new DB takes the system language and translates the defaults", async () => {
    expect(await loadLocale(db, ["en-US"])).toEqual({
      language: "en",
      currency: "EUR",
    });
    expect(await names("categories")).toEqual(DEFAULT_CATEGORIES.en);
    expect(await names("accounts")).toEqual(DEFAULT_ACCOUNTS.en);
    expect(await shouldOnboard(db)).toBe(true);
  });

  it("the choice is kept, the system no longer matters", async () => {
    await loadLocale(db, ["pl"]);
    expect(await loadLocale(db, ["en"])).toEqual({
      language: "pl",
      currency: "PLN",
    });
  });

  it("a DB used before languages stays Czech, in crowns and untouched", async () => {
    await setSetting(db, "onboarding_done", "1");
    expect(await loadLocale(db, ["en-US"])).toEqual({
      language: "cs",
      currency: "CZK",
    });
    expect(await names("categories")).toEqual(DEFAULT_CATEGORIES.cs);
  });

  it("so does one with data but without the wizard's key", async () => {
    await setSetting(db, "monthly_budget", "700000");
    expect((await loadLocale(db, ["en"])).language).toBe("cs");
  });

  it("an unknown stored value does not break the start", async () => {
    await setSetting(db, "language", "xx");
    await setSetting(db, "currency", "XXX");
    expect(await loadLocale(db, ["sk"])).toEqual({
      language: "sk",
      currency: "EUR",
    });
  });
});

describe("applyLanguage", () => {
  it("goes through all languages and back", async () => {
    for (const language of [...LANGUAGES, "cs"] as const) {
      await applyLanguage(db, language);
      expect(await names("categories")).toEqual(DEFAULT_CATEGORIES[language]);
      expect(await names("accounts")).toEqual(DEFAULT_ACCOUNTS[language]);
      expect(await getSetting(db, "language")).toBe(language);
    }
  });

  it("never touches a name the user typed", async () => {
    await db.execute("UPDATE categories SET name = 'Moje' WHERE id = 1");
    await applyLanguage(db, "en");
    expect((await names("categories"))[0]).toBe("Moje");
  });

  it("a taken name is left alone instead of failing", async () => {
    await db.execute(
      "INSERT INTO categories (name, icon, color, kind) VALUES ($1, '📦', '#22c55e', 'expense')",
      [DEFAULT_CATEGORIES.en[0]],
    );
    await applyLanguage(db, "en");
    expect((await names("categories"))[0]).toBe(DEFAULT_CATEGORIES.cs[0]);
  });
});
