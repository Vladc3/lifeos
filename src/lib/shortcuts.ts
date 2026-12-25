// In the order of the menu.
export const MODULES = [
  "today",
  "calendar",
  "habits",
  "finance",
  "goals",
  "review",
  "journal",
  "settings",
] as const;
export type ModuleId = (typeof MODULES)[number];

export interface ShortcutEvent {
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

// Ctrl+1 to Ctrl+8. The calendar came later, so it is the last one: the keys
// people already use stay.
const KEYS: ModuleId[] = [
  ...MODULES.filter((m) => m !== "calendar"),
  "calendar",
];

export const shortcutOf = (module: ModuleId) =>
  `Ctrl+${KEYS.indexOf(module) + 1}`;

// Physical key (code), not event.key: on the Czech layout Ctrl+1 produces "+".
export function moduleForShortcut(event: ShortcutEvent): ModuleId | null {
  if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)
    return null;
  const match = /^Digit([1-8])$/.exec(event.code);
  return match ? KEYS[Number(match[1]) - 1] : null;
}

/** Ctrl+N: new transaction from anywhere (FIN-01). Ctrl+Shift+N is reserved for a new habit. */
export function isNewTransactionShortcut(event: ShortcutEvent): boolean {
  return (
    event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    event.code === "KeyN"
  );
}

/** Ctrl+Shift+N: new habit (PRD kap. 8, HAB-01). */
export function isNewHabitShortcut(event: ShortcutEvent): boolean {
  return (
    event.ctrlKey &&
    event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    event.code === "KeyN"
  );
}

/** SYS-07: by the letter, not the key: Z and Y change places on Czech keyboards. */
export function isUndoShortcut(
  event: Omit<ShortcutEvent, "code"> & { key: string },
): boolean {
  return (
    event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    event.key.toLowerCase() === "z"
  );
}
