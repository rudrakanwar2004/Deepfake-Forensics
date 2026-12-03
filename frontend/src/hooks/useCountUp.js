
import { useEffect, useRef, useState } from "react";

/**
 * Animates a number towards a target value.
 *
 * @param {number} target - Target number.
 * @param {Object} options - Animation configuration.
 * @param {number} options.duration - Animation duration in milliseconds.
 * @param {boolean} options.animate - Whether animation is enabled.
 * @returns {number} Current animated value.
 */
export function useCountUp(
  target,
  {
    duration = 1000,
    animate = true,
  } = {}
) {
  const normalizedTarget = Number.isFinite(Number(target))
    ? Number(target)
    : 0;

  const normalizedDuration =
    Number.isFinite(Number(duration)) && Number(duration) > 0
      ? Number(duration)
      : 1000;

  const [value, setValue] = useState(
    animate ? 0 : normalizedTarget
  );

  const frameRef = useRef(null);
  const currentValueRef = useRef(value);

  useEffect(() => {
    // Cancel any previously scheduled animation frame.
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    // Start from the last displayed value.
    const from = currentValueRef.current;
    const to = normalizedTarget;

    if (!animate || from === to) {
      currentValueRef.current = to;
      setValue(to);
      return undefined;
    }

    let startTime = null;

    const tick = (timestamp) => {
      if (startTime === null) {
        startTime = timestamp;
      }

      const elapsed = timestamp - startTime;

      const progress = Math.min(
        elapsed / normalizedDuration,
        1
      );

      // Ease-out cubic animation.
      const easedProgress =
        1 - Math.pow(1 - progress, 3);

      const nextValue =
        from + (to - from) * easedProgress;

      const roundedValue = Math.round(nextValue);

      currentValueRef.current = roundedValue;
      setValue(roundedValue);

      if (progress < 1) {
        frameRef.current =
          requestAnimationFrame(tick);
      } else {
        currentValueRef.current = to;
        setValue(to);
        frameRef.current = null;
      }
    };

    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [normalizedTarget, normalizedDuration, animate]);

  return value;
}
