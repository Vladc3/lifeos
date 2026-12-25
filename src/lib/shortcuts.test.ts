import { describe, expect, it } from "vitest";
import {
  isNewHabitShortcut,
  isNewTransactionShortcut,
  moduleForShortcut,
  type ShortcutEvent,
  isUndoShortcut,
} from "./shortcuts";

const press = (
  code: string,
  mods: Partial<ShortcutEvent> = {},
): ShortcutEvent => ({
  code,
  ctrlKey: true,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});

describe("moduleForShortcut (PRD kap. 8: Ctrl+1 až Ctrl+8)", () => {
  it.each([
    ["Digit1", "today"],
    ["Digit2", "habits"],
    ["Digit3", "finance"],
    ["Digit4", "goals"],
    ["Digit5", "review"],
    ["Digit6", "journal"],
    ["Digit7", "settings"],
    ["Digit8", "calendar"],
  ] as const)("Ctrl+%s přepne na %s", (code, module) => {
    expect(moduleForShortcut(press(code))).toBe(module);
  });

  it("uses the physical key, so it works on a Czech layout where Ctrl+1 types '+'", () => {
    // event.key would be "+" on cs layout; code stays "Digit1"
    expect(moduleForShortcut(press("Digit1"))).toBe("today");
  });

  it.each([
    ["Ctrl+9", press("Digit9")],
    ["1 bez Ctrl", press("Digit1", { ctrlKey: false })],
    ["Ctrl+Shift+1", press("Digit1", { shiftKey: true })],
    ["Ctrl+Alt+1 (AltGr)", press("Digit1", { altKey: true })],
    ["Ctrl+Meta+1", press("Digit1", { metaKey: true })],
    ["Ctrl+N", press("KeyN")],
  ])("%s nepřepíná modul", (_label, event) => {
    expect(moduleForShortcut(event)).toBeNull();
  });
});

describe("isNewTransactionShortcut (PRD kap. 8: Ctrl+N, FIN-01)", () => {
  it("is Ctrl+N by physical key", () => {
    expect(isNewTransactionShortcut(press("KeyN"))).toBe(true);
  });

  it.each([
    ["N bez Ctrl", press("KeyN", { ctrlKey: false })],
    ["Ctrl+Shift+N (nový návyk)", press("KeyN", { shiftKey: true })],
    ["Ctrl+Alt+N", press("KeyN", { altKey: true })],
    ["Ctrl+Meta+N", press("KeyN", { metaKey: true })],
    ["Ctrl+1", press("Digit1")],
  ])("%s není nová transakce", (_label, event) => {
    expect(isNewTransactionShortcut(event)).toBe(false);
  });
});

describe("isNewHabitShortcut (PRD kap. 8: Ctrl+Shift+N, HAB-01)", () => {
  it("is Ctrl+Shift+N by physical key", () => {
    expect(isNewHabitShortcut(press("KeyN", { shiftKey: true }))).toBe(true);
  });

  it.each([
    ["Ctrl+N (nová transakce)", press("KeyN")],
    ["Shift+N bez Ctrl", press("KeyN", { ctrlKey: false, shiftKey: true })],
    ["Ctrl+Shift+Alt+N", press("KeyN", { shiftKey: true, altKey: true })],
  ])("%s není nový návyk", (_label, event) => {
    expect(isNewHabitShortcut(event)).toBe(false);
  });
});

it("Ctrl+Z goes by the letter, so it works on a Czech keyboard (SYS-07)", () => {
  const press = {
    ctrlKey: true,
    shiftKey: false,
    altKey: false,
    metaKey: false,
  };
  expect(isUndoShortcut({ ...press, key: "z" })).toBe(true);
  expect(isUndoShortcut({ ...press, key: "y" })).toBe(false);
  expect(isUndoShortcut({ ...press, key: "z", shiftKey: true })).toBe(false);
});
