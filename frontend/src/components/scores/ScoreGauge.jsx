
import { TONE_CLASSES } from "../../utils/scoreUtils.js";
import { useCountUp } from "../../hooks/useCountUp.js";
import { useApp } from "../../context/AppContext.jsx";

const R = 50;
const C = 2 * Math.PI * R;

const FALLBACK_TONE = {
  hex: "var(--accent)",
};

function normalizeScore(value) {
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return Math.min(100, Math.max(0, numericValue));
}

export default function ScoreGauge({
  value,
  tone = "accent",
  size = 128,
  label,
  sublabel,
}) {
  const { settings } = useApp();

  // Respect the application's global animation preference.
  const animate = settings?.animations ?? true;

  // Normalize the incoming score.
  const validValue = normalizeScore(value);
  const displayValue = validValue ?? 0;

  // Validate the gauge dimensions.
  const numericSize = Number(size);

  const gaugeSize =
    Number.isFinite(numericSize) && numericSize > 0
      ? Math.min(numericSize, 400)
      : 128;

  // Keep the hook unconditional to follow React's hook rules.
  const counted = useCountUp(displayValue, {
    duration: 1100,
    animate: animate && validValue !== null,
  });

  // Resolve the score color from the shared theme configuration.
  const color =
    TONE_CLASSES?.[tone]?.hex || FALLBACK_TONE.hex;

  const progress =
    validValue === null ? 0 : displayValue / 100;

  const strokeOffset = C * (1 - progress);

  const accessibleLabel =
    label?.trim() || "Score";

  const gaugeLabel =
    validValue === null
      ? `${accessibleLabel}: unavailable`
      : `${accessibleLabel}: ${validValue.toFixed(1)} percent`;

  const transitionEnabled =
    animate && validValue !== null;

  return (
    <div
      className="relative shrink-0"
      style={{
        width: gaugeSize,
        height: gaugeSize,
      }}
      role="img"
      aria-label={gaugeLabel}
    >
      {/* Circular SVG gauge */}
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full -rotate-90"
        aria-hidden="true"
        focusable="false"
      >
        {/* Outer dotted ring */}
        <circle
          cx="60"
          cy="60"
          r="58"
          fill="none"
          stroke="var(--line-strong)"
          strokeWidth="1"
          strokeDasharray="1 4.2"
          opacity="0.8"
        />

        {/* Background track */}
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth="8"
        />

        {/* Score progress */}
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={strokeOffset}
          style={{
            transition: transitionEnabled
              ? "stroke-dashoffset 1.2s cubic-bezier(0.2, 0.8, 0.2, 1)"
              : "none",
            filter:
              validValue !== null
                ? `drop-shadow(0 0 6px ${color})`
                : "none",
          }}
        />
      </svg>

      {/* Center score */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {validValue === null ? (
          <span className="font-mono text-sm font-medium text-mute">
            N/A
          </span>
        ) : (
          <span
            className="font-mono font-semibold tabular-nums leading-none"
            style={{
              fontSize: gaugeSize * 0.24,
              color,
            }}
          >
            {counted}
            <span
              style={{
                fontSize: gaugeSize * 0.12,
              }}
            >
              %
            </span>
          </span>
        )}

        {sublabel && (
          <span
            className="hud-label mt-1 text-center"
            style={{
              fontSize: Math.max(8, gaugeSize * 0.07),
            }}
          >
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
