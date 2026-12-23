// NFR-09: which language and currency this database uses.
import {
  CURRENCIES,
  LANGUAGES,
  detectLocale,
  type Language,
  type Locale,
} from "../i18n";
import { defaultRenames } from "../i18n/defaults";
import { isUsed } from "./onboarding";
import { getSetting, setSetting } from "./settings";
import type { Db } from "./types";

/**
 * Saves the language and translates the default categories and accounts. Only
 * for the first start and the wizard: later their names belong to the user.
 * Names the user typed are not defaults, so they stay.
 */
export async function applyLanguage(db: Db, language: Language): Promise<void> {
  for (const { table, name, from } of defaultRenames(language))
    // OR IGNORE: an active row may already have that name (unique index).
    await db.execute(
      `UPDATE OR IGNORE ${table} SET name = $1 WHERE name IN ($2, $3, $4, $5) AND name <> $1`,
      [name, ...from],
    );
  await setSetting(db, "language", language);
}

/**
 * The saved choice. Without one, a DB used before languages existed stays
 * Czech with crowns, a new one follows the system (`system` = navigator.languages).
 */
export async function loadLocale(
  db: Db,
  system: readonly string[],
): Promise<Locale> {
  const [savedLanguage, savedCurrency] = await Promise.all([
    getSetting(db, "language"),
    getSetting(db, "currency"),
  ]);
  const language = LANGUAGES.find((l) => l === savedLanguage);
  const currency = CURRENCIES.find((c) => c === savedCurrency);
  if (language && currency) return { language, currency };

  const old =
    savedLanguage === null &&
    ((await getSetting(db, "onboarding_done")) !== null || (await isUsed(db)));
  const found = detectLocale(old ? ["cs"] : system);
  const result = {
    language: language ?? found.language,
    currency: currency ?? found.currency,
  };
  if (old) await setSetting(db, "language", result.language);
  else await applyLanguage(db, result.language);
  await setSetting(db, "currency", result.currency);
  return result;
}
