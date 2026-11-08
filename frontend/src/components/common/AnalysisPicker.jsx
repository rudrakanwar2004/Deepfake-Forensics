import { ChevronDown } from "lucide-react";
import { CATEGORIES } from "../../data/mockAnalyses.js";
import { formatDate } from "../../utils/imageUtils.js";
import { useApp } from "../../context/AppContext.jsx";

/** Select any saved analysis (thumbnail + native select for accessibility). */
export default function AnalysisPicker({ value, onChange, label = "Analysis" }) {
  const { history, resolveImage } = useApp();
  const current = history.find((h) => h.id === value);
  const { src } = resolveImage(current);

  return (
    <div className="panel flex flex-wrap items-center gap-3 p-3">
      <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-2">
        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="hud-label">N/A</span>}
      </div>
      <div className="min-w-0 flex-1">
        <label htmlFor="analysis-picker" className="hud-label mb-1 block">
          {label}
        </label>
        <div className="relative">
          <select
            id="analysis-picker"
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-line bg-surface-2 pl-3 pr-9 text-sm outline-none transition-colors hover:border-line-strong focus:border-accent/60"
          >
            {history.map((h) => (
              <option key={h.id} value={h.id}>
                {h.fileName} — {CATEGORIES[h.category].label} · {formatDate(h.createdAt, false)}
              </option>
            ))}
          </select>
          <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
