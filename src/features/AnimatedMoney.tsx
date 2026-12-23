import { useLayoutEffect, useRef } from "react";
import { formatMoney } from "../lib/money";

/** An amount that counts to its new value, so a change is seen. Not on first show. */
export function AnimatedMoney({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useLayoutEffect(() => {
    const element = ref.current;
    const from = shown.current;
    if (!element || from === value) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / 450));
      const eased = 1 - (1 - progress) ** 3;
      // Whole crowns on the way, the exact amount at the end.
      shown.current =
        progress === 1
          ? value
          : Math.round((from + (value - from) * eased) / 100) * 100;
      element.textContent = formatMoney(shown.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span ref={ref}>{formatMoney(value)}</span>;
}
