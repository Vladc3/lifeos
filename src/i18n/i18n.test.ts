import { afterAll, describe, expect, it } from "vitest";
import { checkinContent } from "../lib/checkin";
import { formatDate, formatDay, formatMonth, formatWeek } from "../lib/dates";
import {
  ACCOUNT_ICONS,
  CATEGORY_ICONS,
  ENTRY_ICONS,
  GOAL_ICONS,
  HABIT_ICONS,
  INVESTMENT_ICONS,
} from "../lib/categoryIcons";
import { formatAmountInput, formatMoney, parseAmount } from "../lib/money";
import { cs } from "./cs";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  defaultRenames,
} from "./defaults";
import {
  CURRENCIES,
  LANGUAGES,
  detectLocale,
  dictionaries,
  setLocale,
  ui,
  type Language,
} from "./index";

afterAll(() => setLocale("cs", "CZK")); // the default of the tests

type Leaf = [path: string, value: unknown];
const leaves = (node: unknown, path = ""): Leaf[] =>
  typeof node === "object" && node !== null
    ? Object.entries(node).flatMap(([key, value]) =>
        leaves(value, `${path}.${key}`),
      )
    : [[path, node]];
// Numbers that never stand in a text by themselves.
const ARGS = [7001, 7002, 7003, 7004];
const text = (value: unknown) =>
  typeof value === "function"
    ? String((value as (...args: number[]) => string)(...ARGS))
    : String(value);
const used = (value: unknown) =>
  ARGS.filter((n) => text(value).includes(`${n}`));

describe.each(LANGUAGES)("NFR-09 texts in %s", (language: Language) => {
  const all = leaves(dictionaries[language]("¤"));
  const czech = new Map(leaves(cs("¤")));

  it("has the same texts as Czech, none empty", () => {
    expect(all.map(([path]) => path).sort()).toEqual([...czech.keys()].sort());
    expect(all.filter(([, value]) => !text(value).trim())).toEqual([]);
  });

  it("no text loses a value or the currency", () => {
    const broken = all.filter(([path, value]) => {
      const source = czech.get(path);
      return (
        used(value).join() !== used(source).join() ||
        text(value).includes("¤") !== text(source).includes("¤")
      );
    });
    expect(broken.map(([path]) => path)).toEqual([]);
  });

  it("no text has an emoji, icons are drawn", () => {
    const emoji = /\p{Extended_Pictographic}/u;
    expect(all.filter(([, value]) => emoji.test(text(value)))).toEqual([]);
  });

  it("nothing is left in another language", () => {
    const foreign = {
      en: /[^\p{ASCII}×÷−–…·¤→“”’\u00a0]/u,
      cs: /[ľĺŕôäąćęłńśźż]/i,
      sk: /[ěřůąćęłńśźż]/i,
      pl: /[ěščřžýáíéúůťďňľ]/i,
    }[language];
    expect(all.filter(([, value]) => foreign.test(text(value)))).toEqual([]);
  });

  it("every icon has its own name", () => {
    const names: Record<string, string> = dictionaries[language]("¤").icons;
    const ids = (icons: { id: string }[]) => icons.map((i) => names[i.id]);
    expect(
      ids([
        ...CATEGORY_ICONS,
        ...ACCOUNT_ICONS,
        ...ENTRY_ICONS,
        ...HABIT_ICONS,
        ...GOAL_ICONS,
        ...INVESTMENT_ICONS,
      ]),
    ).not.toContain(undefined);
    expect(new Set(ids(CATEGORY_ICONS)).size).toBe(CATEGORY_ICONS.length);
  });

  it("default names fit the DB and are not used twice", () => {
    for (const names of [
      DEFAULT_CATEGORIES[language],
      DEFAULT_ACCOUNTS[language],
    ]) {
      expect(new Set(names).size).toBe(names.length);
      expect(names.every((n) => n.length > 0 && n.length <= 40)).toBe(true);
    }
    // A name must not mean two different defaults, or a rename would mix them.
    for (const { name, from } of defaultRenames(language)) {
      expect(from).toContain(name);
      for (const other of defaultRenames(language))
        if (other.name !== name)
          expect(from.filter((n) => other.from.includes(n))).toEqual([]);
    }
  });
});

describe("plurals", () => {
  it.each([
    ["en", 1, "1 day"],
    ["en", 0, "0 days"],
    ["en", 2, "2 days"],
    ["sk", 1, "1 deň"],
    ["sk", 3, "3 dni"],
    ["sk", 5, "5 dní"],
    ["pl", 1, "1 dzień"],
    ["pl", 3, "3 dni"],
    ["pl", 12, "12 dni"],
  ] as const)("%s %d → %s", (language, count, expected) => {
    expect(dictionaries[language]("¤").habits.streak(count, false)).toBe(
      expected,
    );
  });

  it.each([
    [1, "1 tydzień"],
    [4, "4 tygodnie"],
    [12, "12 tygodni"],
    [22, "22 tygodnie"],
  ])("pl weeks %d → %s", (count, expected) => {
    expect(dictionaries.pl("¤").habits.streak(count, true)).toBe(expected);
  });
});

describe("detectLocale: the first start follows the system", () => {
  it.each([
    [["cs-CZ", "en"], { language: "cs", currency: "CZK" }],
    [["sk"], { language: "sk", currency: "EUR" }],
    [["pl-PL"], { language: "pl", currency: "PLN" }],
    [["en-US"], { language: "en", currency: "EUR" }],
    [["de-DE", "cs"], { language: "en", currency: "EUR" }], // only the first counts
    [[], { language: "en", currency: "EUR" }],
  ])("%j → %j", (system, expected) => {
    expect(detectLocale(system)).toEqual(expected);
  });
});

describe("numbers and dates follow the language (NFR-09)", () => {
  const plain = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, " ");

  it.each([
    ["en", "EUR", "€1,234.50", "€1,000", "5 Oct 2026", "9 Nov – 15 Nov 2026"],
    [
      "sk",
      "EUR",
      "1 234,50 €",
      "1 000 €",
      "5. 10. 2026",
      "9. 11. – 15. 11. 2026",
    ],
    ["pl", "PLN", "1234,50 zł", "1000 zł", "5 paź 2026", "9 lis – 15 lis 2026"],
    [
      "cs",
      "CZK",
      "1 234,50 Kč",
      "1 000 Kč",
      "5. 10. 2026",
      "9. 11. – 15. 11. 2026",
    ],
  ] as const)("%s", (language, currency, cents, whole, day, week) => {
    setLocale(language, currency);
    expect(plain(formatMoney(123450))).toBe(cents);
    expect(plain(formatMoney(100000))).toBe(whole);
    expect(plain(formatDate("2026-10-05"))).toBe(day);
    expect(plain(formatWeek("2026-11-09"))).toBe(week);
  });

  it("English names the month and the day", () => {
    setLocale("en", "EUR");
    expect(formatMonth("2026-10")).toBe("October 2026");
    expect(formatDay("2026-12-23")).toMatch(/^Wednesday,? 23 December$/);
  });

  it("English may group thousands with a comma, 12,50 stays a decimal", () => {
    setLocale("en", "EUR");
    expect(parseAmount("1,234")).toBe(123400);
    expect(parseAmount("1,234,567.5")).toBe(123456750);
    expect(parseAmount("12,50")).toBe(1250);
    expect(parseAmount("12.50")).toBe(1250);
    expect(parseAmount("12,34,567")).toBeNull();
    expect(parseAmount("0,000")).toBeNull();
    expect(formatAmountInput(12050)).toBe("120.50");
  });

  it.each(LANGUAGES)("%s reads back the amount it shows", (language) => {
    for (const currency of CURRENCIES) {
      setLocale(language, currency);
      const shown = formatMoney(123456750).replace(/[^\d.,\s]/g, "");
      expect(parseAmount(shown)).toBe(123456750);
      expect(parseAmount(formatAmountInput(12050))).toBe(12050);
    }
  });
});

describe("texts outside the components", () => {
  it("the check-in speaks the language and currency", () => {
    setLocale("en", "EUR");
    expect(
      checkinContent({
        kind: "morning",
        habits: [{ name: "Reading", logged: false, auto: false }],
        money: {
          source: "money",
          plan: { state: "left", perDay: 1250, left: 1250 },
        },
        spentToday: 0,
        reviewDue: false,
      }),
    ).toEqual({
      title: "Good morning",
      body: "You have 1 habit today. You have €12.50 for today.",
    });
  });

  it("form labels carry the currency", () => {
    setLocale("pl", "PLN");
    expect(ui.transactionDialog.amount).toBe("Kwota (zł)");
    setLocale("en", "EUR");
    expect(ui.transactionDialog.amount).toBe("Amount (€)");
  });
});
