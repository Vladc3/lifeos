import { describe, expect, it } from "vitest";
import { setLocale } from "../i18n";
import { formatValue, parseValue, sumValues } from "./habitValue";

describe("parseValue (UX-01)", () => {
  it.each([
    ["8", 8],
    [" 8,25 ", 8.25],
    ["8.2", 8.2],
    ["0", 0],
    ["1 200", 1200],
    ["", null],
    ["8.255", null],
    ["-3", null],
    ["8 km", null],
    ["1e3", null],
  ])("%j → %s", (text, value) => {
    expect(parseValue(text)).toBe(value);
  });
});

it("formatValue has the decimals of the language", () => {
  setLocale("en", "EUR");
  expect(formatValue(8.25, "km")).toBe("8.25 km");
  setLocale("cs", "CZK");
  expect(formatValue(8.25, "km")).toBe("8,25 km");
  expect(formatValue(8, null)).toBe("8");
});

it("sumValues adds the days in the range, without a float tail", () => {
  const log = (date: string, value: number | null) => ({
    date,
    value,
    status: "done" as const,
  });
  const logs = [
    log("2027-01-03", 5),
    log("2027-01-04", 0.1),
    log("2027-01-05", 0.2),
    log("2027-01-06", null),
    log("2027-01-11", 9),
  ];
  expect(sumValues(logs, "2027-01-04", "2027-01-10")).toBe(0.3);
});
