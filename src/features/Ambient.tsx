import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ambientAt } from "../lib/ambient";

const now = () => {
  const date = new Date();
  return date.getHours() + date.getMinutes() / 60;
};

/**
 * The light behind the glass (PRD kap. 8): it stands where the sun does and
 * moves only when the time is read again. Also tells the panel under the
 * pointer where the pointer is, for the light on its edge.
 */
export function Ambient({ children }: { children: ReactNode }) {
  const [hour, setHour] = useState(now);

  useEffect(() => {
    const update = () => setHour(now());
    const timer = setInterval(update, 10 * 60_000);
    window.addEventListener("focus", update);
    const onMove = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const glass = event.target.closest<HTMLElement>(".glass, .panel, .list");
      if (!glass) return;
      const box = glass.getBoundingClientRect();
      glass.style.setProperty("--mx", `${event.clientX - box.left}px`);
      glass.style.setProperty("--my", `${event.clientY - box.top}px`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  const { phase, x, y } = ambientAt(hour);
  return (
    <div
      className="ambient"
      data-phase={phase}
      style={{ "--x": `${x}%`, "--y": `${y}%` } as CSSProperties}
    >
      {children}
    </div>
  );
}
