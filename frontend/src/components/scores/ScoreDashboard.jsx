
import { useEffect, useState } from "react";
import { Info } from "lucide-react";

import { isValidBinaryScores } from "../../utils/scoreUtils.js";

/* ---------- Score normalization ---------- */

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

/* ---------- Animated circular percentage ---------- */

function CircularScore({
  label,
  value,
  color,
  status,
  size = 148,
}) {
  const [displayValue, setDisplayValue] = useState(0);

  const validValue = normalizeScore(value);

  const radius = 53;
  const circumference = 2 * Math.PI * radius;

  const progress =
    validValue === null
      ? 0
      : Math.min(100, Math.max(0, displayValue)) / 100;

  const offset = circumference * (1 - progress);

  useEffect(() => {
    if (validValue === null) {
      setDisplayValue(0);
      return undefined;
    }

    const target = validValue;
    const duration = 1400;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

    if (prefersReducedMotion) {
      setDisplayValue(target);
      return undefined;
    }

    let frameId;
    let startTime;

    setDisplayValue(0);

    const animate = (timestamp) => {
      if (startTime === undefined) {
        startTime = timestamp;
      }

      const elapsed = timestamp - startTime;

      const linearProgress = Math.min(
        elapsed / duration,
        1
      );

      // Ease-out cubic animation.
      const easedProgress =
        1 - Math.pow(1 - linearProgress, 3);

      const nextValue = target * easedProgress;

      setDisplayValue(nextValue);

      if (linearProgress < 1) {
        frameId = window.requestAnimationFrame(animate);
      } else {
        setDisplayValue(target);
      }
    };

    frameId = window.requestAnimationFrame(animate);

    return () => {
      if (frameId !== undefined) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [validValue]);

  const scoreLabel =
    validValue === null
      ? `${label}: unavailable`
      : `${label}: ${validValue.toFixed(2)} percent`;

  const displayLabel =
    validValue === null
      ? "N/A"
      : `${displayValue.toFixed(1)}%`;

  const statusLabel =
    validValue === null
      ? "Unavailable"
      : status;

  const textColor =
    validValue === null
      ? "var(--text-muted, var(--muted))"
      : color;

  return (
    <div
      className="flex flex-col items-center gap-3"
      role="img"
      aria-label={scoreLabel}
    >
      {/* Circular gauge */}
      <div
        className="relative"
        style={{
          width: size,
          height: size,
        }}
      >
        <svg
          viewBox="0 0 120 120"
          width="100%"
          height="100%"
          className="-rotate-90 overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          {/* Background ring */}
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--surface-3)"
            strokeWidth="9"
          />

          {/* Progress ring */}
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              transition: "stroke-dashoffset 0.08s linear",
              filter:
                validValue !== null
                  ? `drop-shadow(0 0 5px ${color})`
                  : "none",
            }}
          />
        </svg>

        {/* Score value */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-mono text-3xl font-bold tabular-nums tracking-tight"
            style={{
              color: textColor,
            }}
          >
            {displayLabel}
          </span>

          <span className="mt-1 text-[10px] font-medium uppercase tracking-widest text-mute">
            {label}
          </span>
        </div>
      </div>

      {/* Interpretation label */}
      <span
        className="text-sm font-semibold"
        style={{
          color: textColor,
        }}
      >
        {statusLabel}
      </span>
    </div>
  );
}

/* ---------- Overall assessment dashboard ---------- */

export default function ScoreDashboard({ scores }) {
  const hasValidScores =
    scores !== null &&
    typeof scores === "object" &&
    !Array.isArray(scores) &&
    isValidBinaryScores(scores);

  if (!hasValidScores) {
    return (
      <section
        className="panel space-y-3 p-5"
        aria-labelledby="combined-assessment-title"
      >
        <div>
          <p className="hud-label">
            Overall image assessment
          </p>

          <h3
            id="combined-assessment-title"
            className="mt-1 text-base font-semibold"
          >
            Combined assessment unavailable
          </h3>
        </div>

        <p className="text-sm leading-relaxed text-mute">
          Both CIFAKE and StyleGAN must provide valid Real
          and Fake scores before a combined assessment can
          be displayed.
        </p>

        <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 p-3">
          <Info
            size={14}
            className="mt-0.5 shrink-0 text-violet"
            aria-hidden="true"
          />

          <p className="text-xs leading-relaxed text-mute">
            Individual classifier results remain available
            below. No combined percentage is estimated from
            missing model output.
          </p>
        </div>
      </section>
    );
  }

  // Normalize both values before displaying them.
  const realScore = normalizeScore(scores.real);
  const fakeScore = normalizeScore(scores.fake);

  // Additional protection if the supplied values are malformed.
  if (realScore === null || fakeScore === null) {
    return (
      <section className="panel space-y-3 p-5">
        <div>
          <p className="hud-label">
            Overall image assessment
          </p>

          <h3 className="mt-1 text-base font-semibold">
            Combined assessment unavailable
          </h3>
        </div>

        <p className="text-sm leading-relaxed text-mute">
          The classifier scores could not be interpreted as
          valid percentages. Please check the analysis results.
        </p>
      </section>
    );
  }

  return (
    <section
      className="panel relative overflow-hidden p-5 sm:p-6"
      aria-labelledby="combined-assessment-heading"
    >
      {/* Background accents */}
      <div
        className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-accent/10 blur-3xl"
        aria-hidden="true"
      />

      <div
        className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-danger/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative">
        {/* Dashboard heading */}
        <div className="mb-6">
          <p className="hud-label">
            Combined classifier assessment
          </p>

          <h3
            id="combined-assessment-heading"
            className="mt-1 text-lg font-semibold"
          >
            Overall image assessment
          </h3>

          <p className="mt-1 text-xs text-mute">
            Average of the CIFAKE and StyleGAN classifier outputs.
          </p>
        </div>

        {/* Real and Fake scores */}
        <div className="flex flex-wrap items-center justify-center gap-10 sm:gap-16">
          <CircularScore
            label="REAL"
            value={realScore}
            color="var(--accent)"
            status="Authentic"
          />

          <CircularScore
            label="FAKE"
            value={fakeScore}
            color="var(--danger)"
            status="AI / Synthetic"
          />
        </div>

        {/* Interpretation disclaimer */}
        <div className="mt-6 border-t border-line/70 pt-4">
          <p className="flex items-start justify-center gap-2 text-center text-[11px] leading-relaxed text-mute">
            <Info
              size={13}
              className="mt-0.5 shrink-0 text-violet"
              aria-hidden="true"
            />

            These are averaged model output scores, not
            independently calibrated probabilities or
            definitive proof of authenticity.
          </p>
        </div>
      </div>
    </section>
  );
}
