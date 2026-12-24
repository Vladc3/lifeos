import type { ModuleId } from "../lib/shortcuts";

const paths: Record<ModuleId, string> = {
  today:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1",
  calendar: "M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4M8 14.5h3",
  habits: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17l2.3 2.3L20.5 15",
  finance: "M4 20V11M9.3 20V5M14.7 20v-7M20 20V8",
  goals:
    "M12 3a9 9 0 1 0 9 9M12 7.5a4.5 4.5 0 1 0 4.5 4.5M12 12l8-8M16.5 4v3.5H20",
  review: "M5 4h14v16H5zM8.5 9h7M8.5 12.5h7M8.5 16h4",
  journal:
    "M6 3.5h12v17H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5zM8.5 3.5v17M12 8.5h3M12 12h3",
  settings: "M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4",
};

/** Navigation icons, one line weight, drawn here so no icon package is needed. */
export function ModuleIcon({ module }: { module: ModuleId }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[module]} />
    </svg>
  );
}
