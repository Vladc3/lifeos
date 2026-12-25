import { describe, expect, it } from "vitest";
import {
  HABIT_TEMPLATES,
  templateForm,
  emptyHabitForm,
  validateHabitForm,
  type HabitFormValues,
} from "./habitForm";

const reading: HabitFormValues = {
  ...emptyHabitForm,
  name: " Čtení ",
  icon: "📖",
  type: "count",
  target: "10",
  unit: "stran",
  minValue: "1",
};

describe("validateHabitForm (HAB-01, NFR-07)", () => {
  it("turns a count habit into input, empty texts into null", () => {
    expect(validateHabitForm(reading)).toEqual({
      ok: true,
      value: {
        name: "Čtení",
        icon: "📖",
        identity: null,
        type: "count",
        target_value: 10,
        unit: "stran",
        frequency: "daily",
        days_mask: null,
        weekly_target: null,
        anchor: null,
        min_version: null,
        min_value: 1,
        at_most: 0,
        per_week: 0,
        remind_at: null,
      },
    });
  });

  it("keeps its own reminder time, a broken one is none (HAB-13)", () => {
    const at = (remindAt: string) => {
      const result = validateHabitForm({ ...reading, remindAt });
      return result.ok && result.value.remind_at;
    };
    expect([at("18:00"), at(""), at("25:00")]).toEqual(["18:00", null, null]);
  });

  it("drops target, unit and min value of a yes/no habit", () => {
    const result = validateHabitForm({
      ...reading,
      type: "check",
      minVersion: "do 23:30",
    });
    expect(result.ok && result.value).toMatchObject({
      type: "check",
      target_value: null,
      unit: null,
      min_value: null,
      min_version: "do 23:30",
    });
  });

  it("keeps only the field of the chosen frequency", () => {
    const days = validateHabitForm({
      ...reading,
      frequency: "days",
      daysMask: 0b0001111,
      weeklyTarget: "3",
    });
    expect(days.ok && [days.value.days_mask, days.value.weekly_target]).toEqual(
      [15, null],
    );
    const weekly = validateHabitForm({
      ...reading,
      frequency: "weekly_count",
      daysMask: 0b0001111,
      weeklyTarget: "4",
    });
    expect(
      weekly.ok && [weekly.value.days_mask, weekly.value.weekly_target],
    ).toEqual([null, 4]);
  });

  it("an empty min value means no minimum", () => {
    const result = validateHabitForm({ ...reading, minValue: " " });
    expect(result.ok && result.value.min_value).toBeNull();
  });

  it.each([
    ["name", { name: "  " }],
    ["name", { name: "x".repeat(41) }],
    ["icon", { icon: "" }],
    ["target", { target: "" }],
    ["target", { target: "0" }],
    ["target", { target: "1,555" }],
    ["min", { minValue: "10" }], // must be below the target
    ["min", { minValue: "0" }],
    ["days", { frequency: "days", daysMask: 0 }],
    ["weekly", { frequency: "weekly_count", weeklyTarget: "8" }],
    ["weekly", { frequency: "weekly_count", weeklyTarget: "" }],
  ] as const)("reports %s for %j", (error, change) => {
    expect(validateHabitForm({ ...reading, ...change })).toEqual({
      ok: false,
      error,
    });
  });
});

describe("HABIT_TEMPLATES (HAB-09, PRD kap. 10)", () => {
  it("has the 5 templates of phase 3 (no-spend day comes with HAB-10)", () => {
    expect(HABIT_TEMPLATES.map((t) => t.name)).toEqual([
      "Spánek do 23:00",
      "Trénink",
      "Učení",
      "Čtení",
      "Pitný režim",
    ]);
  });

  it("every template is a valid habit", () => {
    for (const template of HABIT_TEMPLATES)
      expect(validateHabitForm(template).ok, template.name).toBe(true);
  });
});

it("HAB-11: at most has no minimum and is kept only for a number", () => {
  const base = { ...emptyHabitForm, name: "Cigarety", target: "5" };
  const count = validateHabitForm({
    ...base,
    type: "count",
    atMost: true,
    minValue: "9",
  });
  expect(count).toMatchObject({
    ok: true,
    value: { at_most: 1, min_value: null },
  });
  const check = validateHabitForm({ ...base, atMost: true });
  expect(check).toMatchObject({ ok: true, value: { at_most: 0 } });
});

it("HAB-12: a total for the week needs no times a week, minimum or ceiling", () => {
  const run = {
    ...emptyHabitForm,
    name: "Running",
    target: "25",
    frequency: "weekly_count" as const,
    perWeek: true,
    minValue: "99",
    atMost: true,
  };
  expect(validateHabitForm({ ...run, type: "count" })).toMatchObject({
    ok: true,
    value: {
      frequency: "weekly_count",
      weekly_target: 1,
      per_week: 1,
      target_value: 25,
      min_value: null,
      at_most: 0,
    },
  });
  // Yes/no has nothing to add up, so it is asked how many times.
  expect(validateHabitForm({ ...run, type: "check" })).toEqual({
    ok: false,
    error: "weekly",
  });
});

describe("templateForm (HAB-09)", () => {
  it("fills in the chosen template and an own habit starts empty", () => {
    expect(templateForm("1")).toEqual(HABIT_TEMPLATES[1]);
    expect(templateForm("")).toEqual(emptyHabitForm); // Number("") is 0
  });
});
