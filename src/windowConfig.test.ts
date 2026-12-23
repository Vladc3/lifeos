/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) =>
  JSON.parse(readFileSync(`src-tauri/${file}`, "utf8"));

describe("the window on Windows (PRD kap. 8)", () => {
  const [base] = read("tauri.conf.json").app.windows;
  const [windows] = read("tauri.windows.conf.json").app.windows;

  // Tauri replaces the whole array, a field left out would fall back silently.
  it("repeats everything the base window sets", () => {
    expect(windows).toMatchObject(base);
  });

  it("is see-through glass with its own title bar, Linux keeps its own", () => {
    expect(windows).toMatchObject({
      decorations: false,
      transparent: true,
      theme: "Dark",
      windowEffects: { effects: ["acrylic"] },
    });
    expect(base).not.toHaveProperty("decorations");
  });

  it("the title bar may do what its buttons do, on Windows only", () => {
    const { platforms, permissions } = read("capabilities/titlebar.json");
    expect(platforms).toEqual(["windows"]);
    expect(permissions).toEqual([
      "core:window:allow-start-dragging",
      "core:window:allow-minimize",
      "core:window:allow-toggle-maximize",
      "core:window:allow-close",
    ]);
  });
});
