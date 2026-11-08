import { useEffect, useRef, useState } from "react";

/** Animates a number from 0 → target. Skips animation when `animate` is false. */
export function useCountUp(target, { duration = 1000, animate = true } = {}) {
  const [value, setValue] = useState(animate ? 0 : target);
  const frame = useRef(0);

  useEffect(() => {
    if (!animate) {
      setValue(target);
      return undefined;
    }
    const start = performance.now();
    const from = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (p < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target, duration, animate]);

  return value;
}
