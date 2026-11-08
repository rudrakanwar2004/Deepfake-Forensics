import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Plus, ArrowRight, Images, ShieldAlert, HelpCircle, Crosshair, Activity, ScanSearch, FileDown, Info, Settings2, ChevronRight, RotateCcw } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { CATEGORIES, FINDING_TYPES } from "../data/mockAnalyses.js";
import { deriveStatus, average, TONE_CLASSES, SCORE_META } from "../utils/scoreUtils.js";
import { timeAgo } from "../utils/imageUtils.js";
import { getIcon } from "../utils/iconMap.js";
import { Panel, PanelHeader } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import { Badge, SimTag } from "../components/common/Badges.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";
import Tabs from "../components/common/Tabs.jsx";

function StatCard({ icon: Icon, label, value, sub, tone = "accent", onClick, loading }) {
  const t = TONE_CLASSES[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className="panel group focus-ring relative overflow-hidden p-4 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong sm:p-5"
    >
      <div className={clsx("pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40", t.solid)} aria-hidden="true" />
      <div className="relative flex items-start justify-between">
        <span className={clsx("flex h-10 w-10 items-center justify-center rounded-xl", t.bg, t.text)}>
          <Icon size={19} aria-hidden="true" />
        </span>
        <ChevronRight size={16} className="text-mute transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-4 h-8 w-20" />
          <Skeleton className="mt-2 h-3 w-32" />
        </>
      ) : (
        <>
          <p className="relative mt-4 font-mono text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
          <p className="relative mt-1 text-sm text-ink">{label}</p>
          <p className="relative mt-0.5 text-xs text-mute">{sub}</p>
        </>
      )}
    </button>
  );
}

function Histogram({ history, metric, onBin }) {
  const [hover, setHover] = useState(null);
  const bins = useMemo(() => {
    const arr = Array.from({ length: 5 }, (_, i) => ({ lo: i * 20, hi: (i + 1) * 20, count: 0 }));
    history.forEach((h) => {
      const v = h.scores[metric];
      arr[Math.min(4, Math.floor(v / 20))].count += 1;
    });
    return arr;
  }, [history, metric]);
  const max = Math.max(1, ...bins.map((b) => b.count));
  const tone = TONE_CLASSES[SCORE_META[metric].tone];
  const W = 100;
  const H = 52;

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H + 8}`} className="h-56 w-full" role="img" aria-label={`Histogram of ${SCORE_META[metric].label} scores`} preserveAspectRatio="none">
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <line key={g} x1="0" x2={W} y1={H - g * H} y2={H - g * H} stroke="var(--line)" strokeWidth="0.25" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="absolute inset-0 flex items-end gap-2 pb-[3.2%] sm:gap-3" style={{ height: "100%" }}>
          {bins.map((b, i) => {
            const h = (b.count / max) * 100;
            return (
              <button
                key={b.lo}
                type="button"
                disabled={b.count === 0}
                onClick={() => onBin(`${metric}:${b.lo}-${b.hi}`)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${b.lo} to ${b.hi} percent: ${b.count} ${b.count === 1 ? "analysis" : "analyses"}. Open in history.`}
                className="focus-ring group relative flex h-full flex-1 flex-col justify-end disabled:cursor-default"
              >
                {hover === i && (
                  <span className="pop-in absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line-strong bg-surface px-2 py-1 font-mono text-[11px] shadow-lg">
                    {b.count} {b.count === 1 ? "analysis" : "analyses"}
                  </span>
                )}
                <span
                  className={clsx("block w-full rounded-t-md transition-all duration-700", tone.solid, b.count === 0 && "opacity-20")}
                  style={{ height: `${Math.max(b.count === 0 ? 3 : 8, h)}%`, opacity: b.count === 0 ? 0.2 : hover === i ? 1 : 0.8, boxShadow: hover === i ? `0 0 18px ${tone.hex}` : "none" }}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-2 sm:gap-3">
        {bins.map((b) => (
          <span key={b.lo} className="flex-1 text-center font-mono text-[10px] text-mute">
            {b.lo}–{b.hi}%
          </span>
        ))}
      </div>
    </div>
  );
}

const ACTIVITY_ICON = { analysis: ScanSearch, context: HelpCircle, export: FileDown, system: Settings2 };

export default function Overview() {
  const { history, activity, navigate, openAnalysis, resolveImage, settings, resetAllData } = useApp();
  const [loading, setLoading] = useState(settings.animations);
  const [metric, setMetric] = useState("real");

  useEffect(() => {
    if (!loading) return undefined;
    const t = setTimeout(() => setLoading(false), 550);
    return () => clearTimeout(t);
  }, [loading]);

  const stats = useMemo(() => {
    const suspicious = history.filter((h) => ["review", "manipulated"].includes(deriveStatus(h.scores).key)).length;
    const totalFindings = history.reduce((a, h) => a + h.findings.length, 0);
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    return {
      total: history.length,
      recent: history.filter((h) => new Date(h.createdAt).getTime() > weekAgo).length,
      suspicious,
      avgUnc: Math.round(average(history.map((h) => h.scores.unc))),
      totalFindings,
    };
  }, [history]);

  const breakdown = useMemo(() => {
    const map = {};
    history.forEach((h) => h.findings.forEach((f) => (map[f.type] = (map[f.type] || 0) + 1)));
    return Object.entries(map)
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count);
  }, [history]);
  const maxBreak = Math.max(1, ...breakdown.map((b) => b.count));

  const recent = [...history].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);

  if (history.length === 0) {
    return (
      <Panel className="mx-auto mt-10 max-w-2xl">
        <EmptyState
          icon={Images}
          title="No analyses yet"
          message="Your history is empty. Start a new analysis, or restore the seeded demo data to explore the dashboard."
          action={
            <>
              <Button variant="primary" icon={Plus} onClick={() => navigate("new")}>
                Start New Analysis
              </Button>
              <Button variant="secondary" icon={RotateCcw} onClick={resetAllData}>
                Restore demo data
              </Button>
            </>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      {/* welcome */}
      <section className="panel fade-up relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" style={{ background: "radial-gradient(500px 220px at 90% 0%, var(--glow), transparent 70%)" }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 md:block" aria-hidden="true">
          <div className="scan-line" style={{ animationDuration: "5s" }} />
        </div>
        <div className="relative max-w-2xl">
          <p className="hud-label mb-3 text-accent">Visual forensics workspace</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Welcome back, <span className="bg-gradient-to-r from-accent to-violet bg-clip-text text-transparent">Alex</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-mute sm:text-base">
            Inspect images for signs of AI generation and manipulation. Explore the seeded examples below, or run a fresh simulated analysis — everything on this dashboard is mock data for demonstration.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" size="lg" icon={Plus} onClick={() => navigate("new")}>
              Start New Analysis
            </Button>
            <Button variant="secondary" size="lg" iconRight={ArrowRight} onClick={() => navigate("history")}>
              Browse history
            </Button>
          </div>
        </div>
      </section>

      {/* summary cards */}
      <section aria-label="Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={loading} icon={Images} label="Total analyses" value={stats.total} sub={`${stats.recent} in the last 7 days`} onClick={() => navigate("history")} />
        <StatCard loading={loading} icon={ShieldAlert} tone="danger" label="Suspicious images" value={stats.suspicious} sub="Needs review or likely manipulated" onClick={() => navigate("history", { status: "suspicious" })} />
        <StatCard loading={loading} icon={HelpCircle} tone="warn" label="Average uncertainty" value={`${stats.avgUnc}%`} sub="Share of inconclusive assessment" onClick={() => navigate("history", { sort: "uncertainty" })} />
        <StatCard loading={loading} icon={Crosshair} tone="accent" label="Findings detected" value={stats.totalFindings} sub="Across all simulated analyses" onClick={() => navigate("findings")} />
      </section>

      {/* recent + chart */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader
            icon={Images}
            title="Recent analyses"
            subtitle="Click one to reopen its report"
            actions={
              <Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate("history")}>
                View all
              </Button>
            }
          />
          <ul className="grid gap-3 p-4 sm:grid-cols-2">
            {recent.map((h) => {
              const st = deriveStatus(h.scores);
              const { src } = resolveImage(h);
              const Icon = getIcon(CATEGORIES[h.category].icon);
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => openAnalysis(h.id)}
                    className="panel-inset focus-ring group flex w-full gap-3 p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong"
                  >
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-surface-3">
                      {loading ? <Skeleton className="h-full w-full" /> : src ? <img src={src} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" /> : null}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <p className="truncate text-sm font-semibold">{h.fileName}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-mute">
                        <Icon size={12} aria-hidden="true" /> {CATEGORIES[h.category].label}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        <span className="font-mono text-[11px] text-mute">{h.findings.length} finding{h.findings.length === 1 ? "" : "s"}</span>
                      </div>
                      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                        <span className="bg-accent" style={{ width: `${h.scores.real}%` }} />
                        <span className="bg-danger" style={{ width: `${h.scores.ai}%` }} />
                        <span className="bg-warn" style={{ width: `${h.scores.unc}%` }} />
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel>
          <PanelHeader icon={Activity} title="Score distribution" subtitle="Click a bar to open matching analyses" actions={<SimTag>Mock</SimTag>} />
          <Tabs
            value={metric}
            onChange={setMetric}
            ariaLabel="Score metric"
            tabs={[
              { id: "real", label: "Realness" },
              { id: "ai", label: "AI-manipulation" },
              { id: "unc", label: "Uncertainty" },
            ]}
          />
          <div className="p-4 sm:p-5">
            {loading ? <Skeleton className="h-56 w-full" /> : <Histogram history={history} metric={metric} onBin={(bin) => navigate("history", { bin })} />}
          </div>
        </Panel>
      </div>

      {/* breakdown + activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader icon={Crosshair} title="Anomaly categories" subtitle="Where simulated findings cluster" />
          <ul className="space-y-1 p-3">
            {breakdown.length === 0 && <li className="p-6 text-center text-sm text-mute">No findings recorded yet.</li>}
            {breakdown.map((b) => {
              const info = FINDING_TYPES[b.type];
              const Icon = getIcon(info?.icon);
              return (
                <li key={b.type}>
                  <button
                    type="button"
                    onClick={() => navigate("findings", { type: b.type })}
                    className="focus-ring group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate">{info?.title || b.type}</span>
                        <span className="font-mono text-xs text-mute">{b.count}</span>
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                        <span className="block h-full rounded-full bg-gradient-to-r from-accent to-violet transition-all duration-700 group-hover:brightness-125" style={{ width: `${(b.count / maxBreak) * 100}%` }} />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel>
          <PanelHeader icon={Activity} title="Recent activity" subtitle="Latest events in this workspace" />
          <ol className="relative space-y-0 p-4">
            <span className="absolute bottom-6 left-[2.15rem] top-6 w-px bg-line" aria-hidden="true" />
            {activity.slice(0, 7).map((a) => {
              const Icon = ACTIVITY_ICON[a.type] || Info;
              return (
                <li key={a.id} className="relative flex gap-3 py-2.5">
                  <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-accent">
                    <Icon size={14} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">{a.text}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-mute">{timeAgo(a.at)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
