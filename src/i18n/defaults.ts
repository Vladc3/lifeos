// What a new database starts with (migrations 0003, 0010 and 0014), in every language.
// No imports: scripts/demo.ts runs this directly in Node.
export const LANGUAGES = ["en", "cs", "sk", "pl"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_CATEGORIES: Record<Language, string[]> = {
  en: [
    "Food",
    "Eating out",
    "Transport",
    "Car and motorbike",
    "Sport and gym",
    "School",
    "Fun",
    "Subscriptions",
    "Clothes",
    "Other",
    "Work",
    "Other income",
    "Housing",
    "Health",
  ],
  cs: [
    "Jídlo",
    "Jídlo venku",
    "Doprava",
    "Auto a motorka",
    "Sport a gym",
    "Škola",
    "Zábava",
    "Předplatné",
    "Oblečení",
    "Ostatní",
    "Práce / zakázky",
    "Ostatní příjmy",
    "Bydlení",
    "Zdraví",
  ],
  sk: [
    "Jedlo",
    "Jedlo vonku",
    "Doprava",
    "Auto a motorka",
    "Šport a gym",
    "Škola",
    "Zábava",
    "Predplatné",
    "Oblečenie",
    "Ostatné",
    "Práca / zákazky",
    "Ostatné príjmy",
    "Bývanie",
    "Zdravie",
  ],
  pl: [
    "Jedzenie",
    "Jedzenie na mieście",
    "Transport",
    "Auto i motocykl",
    "Sport i siłownia",
    "Szkoła",
    "Rozrywka",
    "Subskrypcje",
    "Ubrania",
    "Inne",
    "Praca / zlecenia",
    "Inne przychody",
    "Mieszkanie",
    "Zdrowie",
  ],
};

export const DEFAULT_ACCOUNTS: Record<Language, string[]> = {
  en: ["Checking", "Cash", "Savings"],
  cs: ["Běžný", "Hotovost", "Spořicí"],
  sk: ["Bežný", "Hotovosť", "Sporiaci"],
  pl: ["Bieżące", "Gotówka", "Oszczędności"],
};

/** Default names in any language (`from`) → the given language. */
export function defaultRenames(language: Language) {
  const all = { categories: DEFAULT_CATEGORIES, accounts: DEFAULT_ACCOUNTS };
  return (["categories", "accounts"] as const).flatMap((table) =>
    all[table][language].map((name, i) => ({
      table,
      name,
      from: LANGUAGES.map((other) => all[table][other][i]),
    })),
  );
}
