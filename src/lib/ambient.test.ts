import { describe, expect, it } from "vitest";
import { ambientAt } from "./ambient";

describe("ambientAt (PRD kap. 8, light behind the glass)", () => {
  it.each([
    [5, "night"],
    [6, "morning"],
    [10, "day"],
    [17, "evening"],
    [21, "night"],
    [0, "night"],
  ])("%i:00 is %s", (hour, phase) => {
    expect(ambientAt(hour).phase).toBe(phase);
  });

  it("the sun goes left to right and is highest in the middle of the day", () => {
    const [rise, noon, set] = [6, 13.5, 20.9].map(ambientAt);
    expect(rise.x).toBeLessThan(noon.x);
    expect(noon.x).toBeLessThan(set.x);
    expect(noon.y).toBeLessThan(rise.y);
    expect(noon.y).toBeLessThan(set.y);
  });

  it("stays on the screen at every hour, across midnight too", () => {
    for (let hour = 0; hour < 24; hour += 0.25) {
      const { x, y } = ambientAt(hour);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
    expect(ambientAt(0).x).toBeGreaterThan(ambientAt(23.75).x);
  });
});
