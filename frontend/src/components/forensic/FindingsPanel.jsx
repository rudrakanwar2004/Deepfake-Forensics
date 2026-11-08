import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Search, ShieldCheck, SearchX, ListFilter, X, Crosshair } from "lucide-react";
import { FINDING_TYPES } from "../../data/mockAnalyses.js";
import { getIcon } from "../../utils/iconMap.js";
import { SeverityBadge, SimTag } from "../common/Badges.jsx";
import EmptyState from "../common/EmptyState.jsx";
import Button from "../common/Button.jsx";
import { SEV_COLOR } from "./BoundingBox.jsx";

const FILTERS = ["All", "High", "Medium", "Low"];

export default function FindingsPanel({ findings, selectedId, onSelect, hoveredId, onHover, onDimmedChange, className }) {
  const [severity, setSeverity] = useState("All");
  const [query, setQuery] = useState("");
  const listRef = useRef(null);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((s) => [s, s === "All" ? findings.length : findings.filter((f) => f.severity === s).length])),
    [findings]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return findings.filter((f) => {
      if (severity !== "All" && f.severity !== severity) return false;
      if (!q) return true;
      return [f.title, f.description, f.detail, f.type].some((t) => t?.toLowerCase().includes(q));
    });
  }, [findings, severity, query]);

  // Tell the canvas which boxes are filtered out so they can be dimmed
  const hiddenKey = findings.filter((f) => !visible.includes(f)).map((f) => f.id).join(",");
  useEffect(() => {
    onDimmedChange?.(new Set(hiddenKey ? hiddenKey.split(",") : []));
  }, [hiddenKey, onDimmedChange]);

  // Keep the selected finding in view inside the list
  useEffect(() => {
    if (!selectedId || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-fid="${selectedId}"]`);
    if (el) listRef.current.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: "smooth" });
  }, [selectedId]);

  const filtersActive = severity !== "All" || query.trim() !== "";

  return (
    <div className={clsx("panel flex min-h-0 flex-col overflow-hidden", className)}>
      <div className="space-y-3 border-b border-line p-3.5">
        <div className="flex items-center gap-2">
          <ListFilter size={15} className="text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Forensic findings</h2>
          <span className="rounded-full bg-surface-3 px-2 py-px font-mono text-[11px] text-mute">
            {visible.length}/{findings.length}
          </span>
          <SimTag className="ml-auto">Simulated</SimTag>
        </div>

        <label className="relative block">
          <span className="sr-only">Search findings</span>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search findings…"
            className="h-9 w-full rounded-lg border border-line bg-surface-2 pl-8 pr-8 text-sm outline-none transition-colors placeholder:text-mute focus:border-accent/60"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="focus-ring absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-mute hover:text-ink">
              <X size={13} />
            </button>
          )}
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by severity">
          {FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeverity(s)}
              aria-pressed={severity === s}
              className={clsx(
                "focus-ring flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                severity === s ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-surface-2 text-mute hover:text-ink"
              )}
            >
              {s !== "All" && <span className="h-1.5 w-1.5 rounded-full" style={{ background: SEV_COLOR[s] }} />}
              {s}
              <span className="font-mono text-[10px] opacity-70">{counts[s]}</span>
            </button>
          ))}
        </div>
      </div>

      <div ref={listRef} className="scrollbar-thin relative min-h-0 flex-1 space-y-2 overflow-y-auto p-3" role="list" aria-label="Findings list">
        {findings.length === 0 ? (
          <EmptyState
            compact
            icon={ShieldCheck}
            title="No anomalies detected"
            message="Nothing crossed the simulated reporting threshold for this image. That's not proof of authenticity — see the uncertainty score."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            compact
            icon={SearchX}
            title="No findings match"
            message="Try a different search term or severity filter."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSeverity("All");
                  setQuery("");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          visible.map((f) => {
            const number = findings.indexOf(f) + 1;
            const active = f.id === selectedId;
            const Icon = getIcon(FINDING_TYPES[f.type]?.icon);
            const color = SEV_COLOR[f.severity];
            return (
              <div key={f.id} role="listitem" data-fid={f.id}>
                <button
                  type="button"
                  onClick={() => onSelect(active ? null : f.id)}
                  onMouseEnter={() => onHover?.(f.id)}
                  onMouseLeave={() => onHover?.(null)}
                  aria-expanded={active}
                  className={clsx(
                    "focus-ring w-full rounded-xl border p-3 text-left transition-all duration-200",
                    active ? "bg-surface-3" : hoveredId === f.id ? "border-line-strong bg-surface-2" : "border-line bg-surface-2/60 hover:border-line-strong hover:bg-surface-2"
                  )}
                  style={active ? { borderColor: color, boxShadow: `0 0 24px -10px ${color}` } : undefined}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-black" style={{ background: color }}>
                      {number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="text-sm font-semibold leading-snug">{f.title}</h3>
                        <SeverityBadge severity={f.severity} />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-mute">{f.description}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full" style={{ width: `${f.confidence}%`, background: color, transition: "width 0.8s ease" }} />
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-mute">{f.confidence}%</span>
                      </div>
                    </div>
                  </div>

                  {active && (
                    <div className="fade-up mt-3 space-y-2.5 border-t border-line pt-3">
                      <div className="flex items-center gap-2 text-xs text-mute">
                        <Icon size={14} style={{ color }} aria-hidden="true" />
                        <span className="font-medium text-ink">Detailed explanation</span>
                      </div>
                      <p className="text-xs leading-relaxed text-ink/90">{f.detail}</p>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-mute">
                        <span className="flex items-center gap-1 rounded bg-surface-2 px-1.5 py-1">
                          <Crosshair size={10} aria-hidden="true" />
                          x {f.box.x.toFixed(2)} · y {f.box.y.toFixed(2)} · w {f.box.w.toFixed(2)} · h {f.box.h.toFixed(2)}
                        </span>
                        <SimTag>Mock finding</SimTag>
                      </div>
                    </div>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
