export type Phase = "morning" | "day" | "evening" | "night";

const RISE = 6;
const SET = 21;

/**
 * Where the light behind the glass is at an hour (0 to 24), in % of the window
 * (PRD kap. 8). The sun crosses from left to right between RISE and SET, the
 * moon does the same at night.
 */
export function ambientAt(hour: number): {
  phase: Phase;
  x: number;
  y: number;
} {
  const up = hour >= RISE && hour < SET;
  const progress = up
    ? (hour - RISE) / (SET - RISE)
    : ((hour - SET + 24) % 24) / (24 - SET + RISE);
  return {
    phase: !up
      ? "night"
      : hour < 10
        ? "morning"
        : hour < 17
          ? "day"
          : "evening",
    x: 25 + progress * 65,
    y: 45 - Math.sin(progress * Math.PI) * 35,
  };
}
