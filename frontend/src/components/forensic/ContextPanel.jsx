import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Newspaper, Calendar, Building2, RefreshCw, Scale, ShieldQuestion, Info } from "lucide-react";
import { CONTEXT_STATUS } from "../../data/mockAnalyses.js";
import { TONE_CLASSES } from "../../utils/scoreUtils.js";
import { getIcon } from "../../utils/iconMap.js";
import { useApp } from "../../context/AppContext.jsx";
import { Badge, SimTag } from "../common/Badges.jsx";
import Button from "../common/Button.jsx";
import EmptyState from "../common/EmptyState.jsx";
import { Skeleton } from "../common/Skeleton.jsx";

export default function ContextPanel({ analysis }) {
  const { toast } = useApp();
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ctx = analysis.context;
  const status = CONTEXT_STATUS[ctx.status] || CONTEXT_STATUS.na;
  const StatusIcon = getIcon(status.icon);
  const tone = TONE_CLASSES[status.tone];
  const sources = ctx.sources.filter((s) => filter === "all" || s.status === filter);

  const rerun = () => {
    setLoading(true);
    timer.current = setTimeout(() => {
      setLoading(false);
      toast({ type: "success", title: "Mock context check complete", message: "Results are fictional and unchanged — no live sources were searched." });
    }, 1400);
  };

  return (
    <div className="space-y-5 p-4 sm:p-5">
      <div className={clsx("flex flex-wrap items-start gap-4 rounded-xl border p-4", tone.border, tone.bg)}>
        <span className={clsx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-surface", tone.border, tone.text)}>
          <StatusIcon size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="hud-label mb-1">Context verdict</p>
          <h3 className={clsx("text-lg font-semibold", tone.text)}>{status.label}</h3>
          <p className="mt-1 text-sm text-mute">{ctx.note}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <SimTag>Mock data</SimTag>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={rerun} loading={loading}>
            Re-run mock check
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="panel-inset p-4">
          <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-accent">
            <Newspaper size={15} aria-hidden="true" /> What context can tell you
          </h4>
          <p className="text-xs leading-relaxed text-mute">Whether a caption, location or date claim agrees with other sources — useful for spotting misattributed or recycled images.</p>
        </div>
        <div className="panel-inset p-4">
          <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-warn">
            <ShieldQuestion size={15} aria-hidden="true" /> What it cannot tell you
          </h4>
          <p className="text-xs leading-relaxed text-mute">Contextual evidence is not proof of image authenticity. A genuine photo can carry a false caption, and a fake can sit beside a true story.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter sources by status">
        <span className="hud-label mr-1">Sources</span>
        {[{ key: "all", label: "All" }, ...Object.values(CONTEXT_STATUS)].map((s) => {
          const count = s.key === "all" ? ctx.sources.length : ctx.sources.filter((x) => x.status === s.key).length;
          if (s.key !== "all" && count === 0) return null;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setFilter(s.key)}
              aria-pressed={filter === s.key}
              className={clsx(
                "focus-ring rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                filter === s.key ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-surface-2 text-mute hover:text-ink"
              )}
            >
              {s.label} <span className="font-mono text-[10px] opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2" role="status" aria-label="Running mock context check">
          {[0, 1].map((i) => (
            <div key={i} className="panel-inset space-y-3 p-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ))}
        </div>
      ) : sources.length === 0 ? (
        <EmptyState compact icon={Scale} title="No sources match" message="Choose another status filter to see more mock sources." action={<Button size="sm" onClick={() => setFilter("all")}>Show all sources</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {sources.map((s, i) => {
            const st = CONTEXT_STATUS[s.status] || CONTEXT_STATUS.na;
            return (
              <article key={s.id} className="panel-inset fade-up flex flex-col p-4 transition-colors hover:border-line-strong" style={{ animationDelay: `${i * 70}ms` }}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={st.tone} icon={getIcon(st.icon)}>
                    {st.label}
                  </Badge>
                  <SimTag>Mock</SimTag>
                </div>
                <h4 className="text-sm font-semibold leading-snug">{s.headline}</h4>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-mute">
                  <span className="flex items-center gap-1.5">
                    <Building2 size={12} aria-hidden="true" /> {s.source}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Calendar size={12} aria-hidden="true" /> {new Date(s.date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-mute">{s.summary}</p>
              </article>
            );
          })}
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-mute">
        <Info size={13} className="mt-px shrink-0 text-violet" aria-hidden="true" />
        All publishers, headlines and people shown here are fictional demonstration content. This prototype does not perform face recognition, identify real people or search live news websites.
      </p>
    </div>
  );
}
