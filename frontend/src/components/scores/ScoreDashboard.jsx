import { Info } from "lucide-react";
import { TONE_CLASSES, SCORE_META, deriveStatus } from "../../utils/scoreUtils.js";
import { Badge } from "../common/Badges.jsx";
import ScoreCard from "./ScoreCard.jsx";

export default function ScoreDashboard({ scores, compact = false }) {
  const status = deriveStatus(scores);
  const total = scores.real + scores.ai + scores.unc;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <ScoreCard kind="real" value={scores.real} compact={compact} />
        <ScoreCard kind="ai" value={scores.ai} compact={compact} />
        <ScoreCard kind="unc" value={scores.unc} compact={compact} />
      </div>

      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3 sm:w-56 sm:shrink-0">
          <span className="hud-label">Overall status</span>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="flex h-2.5 overflow-hidden rounded-full bg-surface-3"
            role="img"
            aria-label={`Realness ${scores.real}%, AI-manipulation ${scores.ai}%, uncertainty ${scores.unc}%, total ${total}%`}
          >
            {["real", "ai", "unc"].map((k) => (
              <div
                key={k}
                className={TONE_CLASSES[SCORE_META[k].tone].solid}
                style={{ width: `${scores[k]}%`, transition: "width 1s ease" }}
                title={`${SCORE_META[k].label}: ${scores[k]}%`}
              />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-mute">
            {["real", "ai", "unc"].map((k) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${TONE_CLASSES[SCORE_META[k].tone].solid}`} />
                {SCORE_META[k].short} {scores[k]}%
              </span>
            ))}
            <span className="ml-auto text-ink">Σ = {total}%</span>
          </div>
        </div>
      </div>

      <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-mute">
        <Info size={13} className="mt-px shrink-0 text-violet" aria-hidden="true" />
        Disclaimer: these scores are mock values generated for demonstration only. They are not scientifically validated probabilities and must not be used as evidence.
      </p>
    </div>
  );
}
