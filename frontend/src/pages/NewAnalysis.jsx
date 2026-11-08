import { useEffect, useRef, useState } from "react";
import { Download, Plus, FlaskConical, Layers, Newspaper, Sparkles, Upload, ScanSearch, FileCheck2, History as HistoryIcon, Clock } from "lucide-react";
import clsx from "clsx";
import { useApp } from "../context/AppContext.jsx";
import { useAnalysisRunner } from "../hooks/useAnalysisRunner.js";
import { analysisFromSample, analysisFromUpload } from "../utils/analysisGenerator.js";
import { imageRegistry, makeThumbnail, formatDate } from "../utils/imageUtils.js";
import { deriveStatus } from "../utils/scoreUtils.js";
import { CATEGORIES } from "../data/mockAnalyses.js";
import { PageHeader, Panel } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import Tabs from "../components/common/Tabs.jsx";
import { Badge, SimTag } from "../components/common/Badges.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";
import ImageUpload from "../components/upload/ImageUpload.jsx";
import AnalysisProgress from "../components/forensic/AnalysisProgress.jsx";
import InspectionWorkspace from "../components/forensic/InspectionWorkspace.jsx";
import ScoreDashboard from "../components/scores/ScoreDashboard.jsx";
import ClassificationPanel from "../components/forensic/ClassificationPanel.jsx";
import ExplanationPanel from "../components/forensic/ExplanationPanel.jsx";
import ContextPanel from "../components/forensic/ContextPanel.jsx";

function Stepper({ current }) {
  const steps = [
    { icon: Upload, label: "Select image" },
    { icon: ScanSearch, label: "Run analysis" },
    { icon: FileCheck2, label: "Review report" },
  ];
  return (
    <ol className="mb-6 flex items-center gap-2 overflow-x-auto" aria-label="Workflow progress">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s.label} className="flex flex-1 items-center gap-2 last:flex-none" aria-current={active ? "step" : undefined}>
            <span
              className={clsx(
                "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium",
                active ? "border-accent bg-accent/10 text-accent" : done ? "border-accent/40 text-accent" : "border-line text-mute"
              )}
            >
              <s.icon size={14} aria-hidden="true" />
              <span className="whitespace-nowrap">
                {i + 1}. {s.label}
              </span>
            </span>
            {i < steps.length - 1 && <span className={clsx("h-px min-w-6 flex-1", done ? "bg-accent/60" : "bg-line")} aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

function ResultsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Compiling forensic report">
      <div className="flex items-center gap-3 text-sm text-accent">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" /> Compiling forensic report…
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-[460px]" />
        <Skeleton className="h-[460px]" />
      </div>
    </div>
  );
}

export default function NewAnalysis() {
  const { route, navigate, history, settings, addAnalysis, toast, pushActivity } = useApp();
  const [selected, setSelected] = useState(null);
  const [pending, setPending] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [freshId, setFreshId] = useState(null);
  const [tab, setTab] = useState("classification");
  const pendingRef = useRef(null);
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const revealTimer = useRef(null);
  useEffect(() => () => clearTimeout(revealTimer.current), []);

  const runner = useAnalysisRunner({
    fast: settings.fastMode,
    onComplete: () => {
      const entry = pendingRef.current;
      if (!entry) return;
      if (entry.source === "upload" && selectedRef.current?.src) imageRegistry.set(entry.id, selectedRef.current.src);
      addAnalysis(entry);
      setFreshId(entry.id);
      setTab("classification");
      setRevealing(true);
      revealTimer.current = setTimeout(() => setRevealing(false), 1100);
      toast({ type: "success", title: "Analysis complete", message: `${entry.fileName} — report is ready (simulated).` });
      navigate("new", { open: entry.id });
    },
  });

  const openEntry = history.find((e) => e.id === route.params.open) || null;
  const running = runner.status === "running" || runner.status === "error";
  const phase = running ? "running" : revealing ? "revealing" : openEntry ? "results" : "select";

  const startAnalysis = async () => {
    if (!selected) return;
    const id = `an-${Date.now().toString(36)}`;
    let entry;
    if (selected.kind === "sample") entry = analysisFromSample(selected.sampleId, id);
    else {
      const thumb = await makeThumbnail(selected.src);
      entry = analysisFromUpload({ id, ...selected, thumb });
    }
    pendingRef.current = entry;
    setPending(entry);
    runner.start({ fail: settings.simulateFailure });
  };

  const cancel = () => {
    runner.cancel();
    setPending(null);
    toast({ type: "info", title: "Analysis cancelled", message: "Nothing was saved. You can start again any time." });
  };
  const restart = () => {
    runner.start({ fail: false });
    toast({ type: "info", title: "Analysis restarted" });
  };

  const exportReport = () => {
    const e = openEntry;
    const report = {
      disclaimer: "SIMULATED DEMONSTRATION DATA — not forensic evidence, not scientifically validated.",
      fileName: e.fileName,
      analysedAt: e.createdAt,
      category: CATEGORIES[e.category].label,
      status: deriveStatus(e.scores).label,
      scores: e.scores,
      findings: e.findings,
      explanation: e.explanation,
      context: e.context,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `forensic-report-${e.fileName.replace(/\.[^.]+$/, "")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushActivity("export", `Forensic report exported for ${e.fileName}`);
    toast({ type: "success", title: "Report exported", message: "Saved as JSON (mock data)." });
  };

  /* ---------------- running ---------------- */
  if (phase === "running" && pending) {
    return (
      <div>
        <PageHeader eyebrow="Step 2 · Simulated inspection" title="Analysing image…" description="A multi-stage forensic pipeline is being simulated. Nothing here uses real AI." />
        <AnalysisProgress
          analysis={pending}
          src={selected?.src}
          aspect={pending.width / pending.height}
          runner={runner}
          onCancel={cancel}
          onRestart={restart}
          onRetry={() => runner.start({ fail: false })}
        />
      </div>
    );
  }

  /* ---------------- results ---------------- */
  if (phase === "revealing") {
    return (
      <div>
        <PageHeader eyebrow="Step 3 · Report" title="Generating report…" />
        <ResultsSkeleton />
      </div>
    );
  }

  if (phase === "results") {
    const e = openEntry;
    const status = deriveStatus(e.scores);
    return (
      <div key={e.id}>
        <PageHeader
          eyebrow="Step 3 · Forensic report (simulated)"
          title={e.fileName}
          description={`${CATEGORIES[e.category].label} · analysed ${formatDate(e.createdAt)}`}
          actions={
            <>
              <Badge tone={status.tone} className="!px-3 !py-1.5 !text-xs">
                {status.label}
              </Badge>
              <Button variant="secondary" icon={Download} onClick={exportReport}>
                Export JSON
              </Button>
              <Button variant="secondary" icon={HistoryIcon} onClick={() => navigate("history")}>
                History
              </Button>
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => {
                  setSelected(null);
                  navigate("new");
                }}
              >
                Analyze another
              </Button>
            </>
          }
        />
        <div className="space-y-5">
          <ScoreDashboard scores={e.scores} compact />
          <InspectionWorkspace analysis={e} scanOnMount={freshId === e.id} />
          <Panel className="overflow-hidden">
            <Tabs
              value={tab}
              onChange={setTab}
              ariaLabel="Report sections"
              tabs={[
                { id: "classification", label: "Classification & metadata", icon: Layers },
                { id: "explanation", label: "Explanation", icon: Sparkles },
                { id: "context", label: "Context verification", icon: Newspaper, badge: e.context.sources.length },
              ]}
            />
            <div role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="fade-up">
              {tab === "classification" && <ClassificationPanel analysis={e} />}
              {tab === "explanation" && <ExplanationPanel analysis={e} />}
              {tab === "context" && <ContextPanel analysis={e} />}
            </div>
          </Panel>
        </div>
      </div>
    );
  }

  /* ---------------- select ---------------- */
  return (
    <div>
      <PageHeader
        eyebrow="Step 1 · Select an image"
        title="New analysis"
        description="Upload an image or choose a sample, then run the simulated multi-stage forensic inspection."
        actions={
          settings.simulateFailure && (
            <span className="flex items-center gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
              <FlaskConical size={14} /> Failure simulation is ON — the first run will fail so you can retry.
            </span>
          )
        }
      />
      <Stepper current={0} />
      <ImageUpload value={selected} onChange={setSelected} onRemove={() => setSelected(null)} onAnalyze={startAnalysis} />
      <p className="mt-4 flex items-center gap-2 text-xs text-mute">
        <Clock size={13} aria-hidden="true" /> Simulated analysis takes about {settings.fastMode ? "5" : "10"} seconds. <SimTag>No real AI</SimTag>
      </p>
    </div>
  );
}
