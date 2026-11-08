import { useEffect, useState } from "react";
import { TONE_CLASSES } from "../../utils/scoreUtils.js";
import { useCountUp } from "../../hooks/useCountUp.js";
import { useApp } from "../../context/AppContext.jsx";

const R = 50;
const C = 2 * Math.PI * R;

export default function ScoreGauge({ value, tone = "accent", size = 128, label, sublabel }) {
  const { settings } = useApp();
  const animate = settings.animations;
  const [shown, setShown] = useState(animate ? 0 : value);
  const counted = useCountUp(value, { duration: 1100, animate });
  const color = TONE_CLASSES[tone].hex;

  useEffect(() => {
    if (!animate) {
      setShown(value);
      return undefined;
    }
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value, animate]);

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label || "Score"}: ${value} percent`}
    >
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r="58" fill="none" stroke="var(--line-strong)" strokeWidth="1" strokeDasharray="1 4.2" opacity="0.8" />
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - shown / 100)}
          style={{
            transition: "stroke-dashoffset 1.2s cubic-bezier(0.2, 0.8, 0.2, 1)",
            filter: `drop-shadow(0 0 6px ${color})`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono font-semibold tabular-nums leading-none" style={{ fontSize: size * 0.24, color }}>
          {counted}
          <span style={{ fontSize: size * 0.12 }}>%</span>
        </span>
        {sublabel && <span className="hud-label mt-1" style={{ fontSize: Math.max(8, size * 0.07) }}>{sublabel}</span>}
      </div>
    </div>
  );
}
