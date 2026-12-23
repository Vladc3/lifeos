// Money is always integer haléře (CLAUDE.md). Parsing works on the text,
// never through a float: 0.29 * 100 would give 28.999…
import { locale } from "../i18n";

// Comma and dot are both the decimal separator (FIN-01), so "1.234" is
// 3 decimals and invalid. Spaces (incl. NBSP from formatMoney) group thousands.
// Only English groups them with a comma: there "1,234" is a thousand and more.
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/;
const AMOUNT = /^(\d+)(?:[.,](\d{1,2}))?$/;

/** Amount typed by the user → haléře, or null when it is not a valid amount > 0. */
export function parseAmount(input: string): number | null {
  let text = input.replace(/\s/g, "");
  if (locale.language === "en" && GROUPED.test(text))
    text = text.replace(/,/g, "");
  const match = AMOUNT.exec(text);
  if (!match) return null;
  const [, crowns, fraction = ""] = match;
  const halere = Number(crowns) * 100 + Number(fraction.padEnd(2, "0"));
  return halere > 0 && Number.isSafeInteger(halere) ? halere : null;
}

/** 123450 → "1 234,50 Kč", 100000 → "1 000 Kč" (Intl, by language and currency). */
export function formatMoney(halere: number): string {
  const digits = halere % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(locale.tag, {
    style: "currency",
    currency: locale.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(halere / 100);
}

/** Value for the amount field when editing: 12050 → "120,50", 100000 → "1000". */
export function formatAmountInput(halere: number): string {
  if (halere < 0) return `-${formatAmountInput(-halere)}`;
  const crowns = Math.floor(halere / 100);
  const rest = halere % 100;
  return rest === 0
    ? String(crowns)
    : `${crowns}${locale.language === "en" ? "." : ","}${String(rest).padStart(2, "0")}`;
}

/** Budget or limit as typed: empty or zero = 0 (no limit), otherwise like parseAmount. */
export function parseOptionalAmount(input: string): number | null {
  const text = input.replace(/\s/g, "");
  return text === "" || /^0+([.,]0{1,2})?$/.test(text) ? 0 : parseAmount(text);
}
