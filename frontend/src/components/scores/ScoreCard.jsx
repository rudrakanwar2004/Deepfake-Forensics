
import {
  TONE_CLASSES,
  SCORE_META,
  interpretScore,
} from "../../utils/scoreUtils.js";

import { getIcon } from "../../utils/iconMap.js";
import ScoreGauge from "./ScoreGauge.jsx";

export default function ScoreCard({
  kind,
  value,
  compact = false,
}) {
  const meta = SCORE_META?.[kind];

  // Ignore unsupported score types.
  if (!meta) {
    return null;
  }

  // Normalize the score without confusing unavailable values
  // with a genuine score of zero.
  const rawValue =
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
      ? NaN
      : Number(value);

  const validValue = Number.isFinite(rawValue)
    ? Math.min(100, Math.max(0, rawValue))
    : null;

  const tone = TONE_CLASSES?.[meta.tone] || {
    solid: "bg-surface-3",
    text: "text-mute",
    hex: null,
  };

  const Icon = getIcon(meta.icon);

  const scoreLabel =
    validValue === null
      ? "Unavailable"
      : `${validValue.toFixed(1)}%`;

  const interpretation =
    validValue === null
      ? "A valid score is not available for this analysis."
      : interpretScore(kind, validValue);

  const gaugeSize = compact ? 92 : 112;

  const progressValue =
    validValue === null ? undefined : validValue;

  return (
    <section
      className="panel group relative overflow-hidden p-3.5 transition-colors hover:border-line-strong sm:p-5"
      aria-label={`${meta.label} score`}
    >
      {/* Background accent */}
      <div
        className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-3xl ${tone.solid}`}
        aria-hidden="true"
      />

      <div className="relative flex items-center gap-3 sm:gap-4">
        {/* Score gauge */}
        <ScoreGauge
          value={validValue}
          tone={meta.tone}
          size={gaugeSize}
          label={`${meta.label} score: ${scoreLabel}`}
        />

        {/* Score information */}
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex min-w-0 items-center gap-2">
            {Icon && (
              <Icon
                size={15}
                className={`${tone.text} shrink-0`}
                aria-hidden="true"
              />
            )}

            <h3 className="truncate text-sm font-semibold">
              {meta.label} Score
            </h3>
          </div>

          <p className="font-mono text-sm font-semibold text-ink">
            {scoreLabel}
          </p>

          <p className="mt-2 text-xs leading-relaxed text-mute">
            {interpretation}
          </p>
        </div>
      </div>

      {/* Score progress indicator */}
      <div
        className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-surface-3"
        role="progressbar"
        aria-label={`${meta.label} score`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressValue}
        aria-valuetext={scoreLabel}
      >
        <div
          className={`h-full rounded-full ${tone.solid}`}
          style={{
            width: `${validValue ?? 0}%`,
            transition:
              "width 1.2s cubic-bezier(0.2, 0.8, 0.2, 1)",
            boxShadow: tone.hex
              ? `0 0 10px ${tone.hex}`
              : "none",
          }}
          aria-hidden="true"
        />
      </div>
    </section>
  );
}
