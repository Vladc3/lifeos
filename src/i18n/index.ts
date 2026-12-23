// NFR-09: the language and currency of the running app. main.tsx sets them
// before it loads the screens, so `ui` never changes while they are shown;
// a new choice reloads the window.
import { cs } from "./cs";
import { LANGUAGES, type Language } from "./defaults";
import { en, type Texts } from "./en";
import { pl } from "./pl";
import { sk } from "./sk";

export { LANGUAGES, type Language };
export const CURRENCIES = ["EUR", "CZK", "PLN"] as const;
export type Currency = (typeof CURRENCIES)[number];
export interface Locale {
  language: Language;
  currency: Currency;
}

const SYMBOLS: Record<Currency, string> = { EUR: "€", CZK: "Kč", PLN: "zł" };
// en-GB: day before month, the week starts on Monday like in the whole app.
const TAGS = { en: "en-GB", cs: "cs-CZ", sk: "sk-SK", pl: "pl-PL" };

export const dictionaries: Record<Language, (currency: string) => Texts> = {
  en,
  cs,
  sk,
  pl,
};

export let locale: Locale & { tag: string } = {
  language: "en",
  currency: "EUR",
  tag: TAGS.en,
};
export let ui: Texts = en(SYMBOLS.EUR);

export function setLocale(language: Language, currency: Currency): void {
  locale = { language, currency, tag: TAGS[language] };
  ui = dictionaries[language](SYMBOLS[currency]);
}

/** First start: the system's first language, or English with euros. */
export function detectLocale(system: readonly string[]): Locale {
  const code = system[0]?.slice(0, 2).toLowerCase();
  const language = LANGUAGES.find((l) => l === code) ?? "en";
  const currency =
    language === "cs" ? "CZK" : language === "pl" ? "PLN" : "EUR";
  return { language, currency };
}
