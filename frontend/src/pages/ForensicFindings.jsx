import { useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Search, Microscope, ScanSearch, Plus, X, SearchX } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { FINDING_TYPES, CATEGORIES } from "../data/mockAnalyses.js";
import { PageHeader, Panel, PanelHeader } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import AnalysisPicker from "../components/common/AnalysisPicker.jsx";
import { SeverityBadge, SimTag } from "../components/common/Badges.jsx";
import InspectionWorkspace from "../components/forensic/InspectionWorkspace.jsx";
import { SEV_COLOR } from "../components/forensic/BoundingBox.jsx";

export default function ForensicFindings() {
  const { history, activeAnalysis, setActiveId, route, navigate, resolveImage } = useApp();
  const [focus, setFocus] = useState(null);
  const [type, setType] = useState(route.params.type || "all");
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const workspaceRef = useRef(null);

  useEffect(() => {
    if (route.path === "findings") setType(FINDING_TYPES[route.params.type] ? route.params.type : "all");
  }, [route]);

  const analysis = activeAnalysis || history[0] || null;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history
      .flatMap((entry) => entry.findings.map((f, i) => ({ entry, f, number: i + 1 })))
      .filter(({ f, entry }) => {
        if (type !== "all" && f.type !== type) return false;
        if (severity !== "all" && f.severity !== severity) return false;
        return !q || `${f.title} ${f.description} ${entry.fileName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.f.confidence - a.f.confidence);
  }, [history, type, severity, query]);

  if (!analysis) {
    return (
      <Panel className="mx-auto mt-10 max-w-2xl">
        <EmptyState icon={Microscope} title="Nothing to inspect yet" message="Run an analysis (or restore the demo data from Settings) to explore forensic findings." action={<Button variant="primary" icon={Plus} onClick={() => navigate("new")}>Start new analysis</Button>} />
      </Panel>
    );
  }

  const inspect = (entry, findingId) => {
    setActiveId(entry.id);
    setFocus({ findingId, nonce: Date.now() });
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Inspection bench"
        title="Forensic findings"
        description="Pick any analysis, then click a numbered box on the image or a finding in the list to inspect it. Browse every finding across analyses in the catalogue below."
        actions={
          <Button variant="secondary" icon={ScanSearch} onClick={() => navigate("new", { open: analysis.id })}>
            Open full report
          </Button>
        }
      />

      <div ref={workspaceRef} className="scroll-mt-24 space-y-4">
        <AnalysisPicker
          value={analysis.id}
          onChange={(id) => {
            setActiveId(id);
            setFocus(null);
          }}
          label="Analysis under inspection"
        />
        <InspectionWorkspace key={`${analysis.id}-${focus?.nonce || 0}`} analysis={analysis} initialSelectedId={focus?.findingId} />
      </div>

      <Panel className="mt-8">
        <PanelHeader icon={Crosshair} title="Finding catalogue" subtitle={`${rows.length} finding${rows.length === 1 ? "" : "s"} across ${history.length} analyses`} actions={<SimTag>Simulated</SimTag>} />
        <div className="grid gap-3 border-b border-line p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]">
          <label className="relative block sm:col-span-2 lg:col-span-1">
            <span className="sr-only">Search catalogue</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, description or file…"
              className="h-10 w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 text-sm outline-none placeholder:text-mute focus:border-accent/60"
            />
          </label>
          <select
            aria-label="Filter by anomaly type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="h-10 cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent/60"
          >
            <option value="all">All anomaly types</option>
            {Object.values(FINDING_TYPES).map((t) => (
              <option key={t.key} value={t.key}>
                {t.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="h-10 cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent/60"
          >
            <option value="all">All severities</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            compact
            icon={SearchX}
            title="No findings match"
            message="Adjust the filters to see more findings."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setType("all");
                  setSeverity("all");
                  setQuery("");
                  navigate("findings");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(({ entry, f, number }) => {
              const { src } = resolveImage(entry);
              return (
                <li key={`${entry.id}-${f.id}`} className="flex flex-wrap items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-2/60 sm:px-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-black" style={{ background: SEV_COLOR[f.severity] }}>
                    {number}
                  </span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate text-sm font-semibold">{f.title}</p>
                    <p className="truncate text-xs text-mute">{f.description}</p>
                  </div>
                  <div className="flex min-w-0 items-center gap-2 basis-44">
                    <span className="h-8 w-11 shrink-0 overflow-hidden rounded bg-surface-3">{src && <img src={src} alt="" className="h-full w-full object-cover" />}</span>
                    <span className="min-w-0 text-xs">
                      <span className="block truncate">{entry.fileName}</span>
                      <span className="block truncate text-mute">{CATEGORIES[entry.category].label}</span>
                    </span>
                  </div>
                  <SeverityBadge severity={f.severity} />
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-mute">{f.confidence}%</span>
                  <Button size="sm" variant="outline" icon={Microscope} onClick={() => inspect(entry, f.id)}>
                    Inspect
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {type !== "all" && (
          <div className="border-t border-line p-3 text-xs text-mute">
            Filtered by <span className="text-ink">{FINDING_TYPES[type]?.title}</span>
            <button type="button" onClick={() => setType("all")} className="focus-ring ml-2 inline-flex items-center gap-1 rounded text-accent hover:underline">
              <X size={11} /> remove
            </button>
          </div>
        )}
      </Panel>
    </div>
  );
}
