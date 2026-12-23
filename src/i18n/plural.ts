type Forms = [one: string, few: string, many: string];

/** Czech, Slovak and Polish have three forms: 1 den, 2 dny, 5 dní. */
export function plural(
  language: "cs" | "sk" | "pl",
  count: number,
  [one, few, many]: Forms,
): string {
  const rule = new Intl.PluralRules(language).select(count);
  return rule === "one" ? one : rule === "few" ? few : many;
}
