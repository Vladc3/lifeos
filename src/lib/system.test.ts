import { describe, expect, it } from "vitest";
import { backupFileName, checkNewPin } from "./system";

it("backupFileName (NFR-05) sorts by time and is valid on Windows", () => {
  expect(backupFileName("2026-12-23", "09:05:07")).toBe(
    "life-os-2026-12-23-090507.db",
  );
});

describe("checkNewPin (NFR-06)", () => {
  it.each(["1234", "000000", "123456789012"])("%s is fine", (pin) => {
    expect(checkNewPin(pin, pin)).toBeNull();
  });
  it.each(["", "123", "1234567890123", "12a4", " 1234", "１２３４"])(
    "%j is not 4–12 digits",
    (pin) => expect(checkNewPin(pin, pin)).toBe("format"),
  );
  it("must be typed twice the same", () => {
    expect(checkNewPin("1234", "1235")).toBe("mismatch");
  });
});
