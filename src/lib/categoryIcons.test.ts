import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ICONS,
  CATEGORY_ICONS,
  ENTRY_ICONS,
  GOAL_ICONS,
  HABIT_ICONS,
  INVESTMENT_ICONS,
  categoryIcon,
} from "./categoryIcons";
import { HABIT_TEMPLATES, emptyHabitForm } from "./habitForm";

const PICKERS = {
  CATEGORY_ICONS,
  ACCOUNT_ICONS,
  HABIT_ICONS,
  GOAL_ICONS,
  INVESTMENT_ICONS,
};

describe("FIN-03 category icons", () => {
  it("every default category has its own icon", () => {
    const sql = readFileSync(
      "src-tauri/migrations/0003_default_categories.sql",
      "utf8",
    );
    const emojis = [...sql.matchAll(/^ {2}\('[^']+', '([^']+)'/gm)].map(
      (m) => m[1],
    );
    expect(emojis).toHaveLength(12);
    expect(
      emojis.filter((e) => !CATEGORY_ICONS.some((i) => i.id === e)),
    ).toEqual([]);
    expect(new Set(emojis.map((e) => categoryIcon(e).path)).size).toBe(12);
  });

  it("an emoji typed without the variation selector is the same icon", () => {
    expect(categoryIcon("🍽").id).toBe("🍽️");
  });

  it("an emoji without a drawing gets the box, not an empty place", () => {
    expect(categoryIcon("🦄").id).toBe("📦");
  });

  it("it can be another drawing: a habit gets a tick, not a box", () => {
    expect(categoryIcon("🦄", "✅").id).toBe("✅");
    expect(categoryIcon("📖", "✅").id).toBe("📖");
  });

  it.each(Object.entries(PICKERS))(
    "%s offers no icon or drawing twice",
    (_, icons) => {
      for (const key of ["id", "path"] as const)
        expect(new Set(icons.map((i) => i[key])).size).toBe(icons.length);
    },
  );

  it("every habit the app offers has its icon in the picker", () => {
    const ids = HABIT_ICONS.map((i) => i.id);
    for (const { icon } of [...HABIT_TEMPLATES, emptyHabitForm, { icon: "💸" }])
      expect(ids).toContain(icon);
  });

  it("FIN-13: every default account and every kind of entry is drawn", () => {
    const sql = readFileSync("src-tauri/migrations/0010_accounts.sql", "utf8");
    const emojis = [...sql.matchAll(/^ {2}\(\d, '[^']+', '([^']+)'/gm)].map(
      (m) => m[1],
    );
    expect(emojis).toHaveLength(3);
    for (const id of [...emojis, "🔀", "📈"])
      expect(categoryIcon(id).id).toBe(id);
    for (const id of emojis)
      expect(ACCOUNT_ICONS.map((i) => i.id)).toContain(id);
  });

  it("every drawing is a valid SVG path", () => {
    const arity: Record<string, number> = {
      m: 2,
      l: 2,
      h: 1,
      v: 1,
      c: 6,
      s: 4,
      q: 4,
      a: 7,
      z: 0,
    };
    const broken = [...Object.values(PICKERS).flat(), ...ENTRY_ICONS].filter(
      ({ path }) =>
        [...path.matchAll(/([a-z])([^a-z]*)/gi)].some(([, command, args]) => {
          const count = args.match(/-?(\d*\.\d+|\d+)/g)?.length ?? 0;
          const n = arity[command.toLowerCase()];
          return n === 0 ? count > 0 : count === 0 || count % n > 0;
        }),
    );
    expect(broken.map((i) => i.id)).toEqual([]);
  });
});
