import type { DayStatus } from "../../lib/habits";

/** How a day of a habit looks, in the matrix and in the diary. */
export const cellLook: Record<
  DayStatus,
  { symbol: string; className: string }
> = {
  done: { symbol: "✓", className: "bg-success text-bg" },
  minimum: { symbol: "◐", className: "bg-warning text-bg" },
  missed: { symbol: "✗", className: "bg-text/5 text-danger" },
  rest: { symbol: "–", className: "bg-text/5 text-text-muted" },
  pending: { symbol: "·", className: "bg-text/5 text-text-muted" },
  unscheduled: { symbol: "", className: "bg-text/2" },
};
