import { TONE_CLASSES, SCORE_META, interpretScore } from "../../utils/scoreUtils.js";
import { getIcon } from "../../utils/iconMap.js";
import { SimTag } from "../common/Badges.jsx";
import ScoreGauge from "./ScoreGauge.jsx";

export default function ScoreCard({ kind, value, compact = false }) {
  const meta = SCORE_META[kind];
  const tone = TONE_CLASSES[meta.tone];
  const Icon = getIcon(meta.icon);

  return (
    <div className="panel group relative overflow-hidden p-4 transition-colors hover:border-line-strong sm:p-5">
      <div className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-3xl ${tone.solid}`} aria-hidden="true" />
      <div className="relative flex items-center gap-4">
        <ScoreGauge value={value} tone={meta.tone} size={compact ? 92 : 112} label={`${meta.label} score`} />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2">
            <Icon size={15} className={tone.text} aria-hidden="true" />
            <h3 className="text-sm font-semibold">{meta.label} Score</h3>
          </div>
          <SimTag>Mock value</SimTag>
          <p className="mt-2 text-xs leading-relaxed text-mute">{interpretScore(kind, value)}</p>
        </div>
      </div>
      <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <div
          className={`h-full rounded-full ${tone.solid}`}
          style={{ width: `${value}%`, transition: "width 1.2s cubic-bezier(0.2,0.8,0.2,1)", boxShadow: `0 0 10px ${tone.hex}` }}
        />
      </div>
    </div>
  );
}
