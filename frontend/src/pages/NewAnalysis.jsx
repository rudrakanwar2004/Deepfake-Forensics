
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Plus,
  Layers,
  Newspaper,
  Sparkles,
  Upload,
  ScanSearch,
  FileCheck2,
  History as HistoryIcon,
  Clock,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Image as ImageIcon,
} from "lucide-react";
import clsx from "clsx";

import { useApp } from "../context/AppContext.jsx";
import { imageRegistry, formatDate } from "../utils/imageUtils.js";

import { saveOriginalImage } from "../utils/imageStorage.js";

import { PageHeader, Panel } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import Tabs from "../components/common/Tabs.jsx";
import { Badge } from "../components/common/Badges.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";

import ImageUpload from "../components/upload/ImageUpload.jsx";
import InspectionWorkspace from "../components/forensic/InspectionWorkspace.jsx";
import ClassificationPanel from "../components/forensic/ClassificationPanel.jsx";
import ExplanationPanel from "../components/forensic/ExplanationPanel.jsx";
import ContextPanel from "../components/forensic/ContextPanel.jsx";

import { analyzeImageStream } from "../services/api.js";
import { adaptAnalysisResult } from "../utils/analysisAdapter.js";

/* ============================================================
   1. PIPELINE STAGES
============================================================ */

const PIPELINE_STAGES = [
  {
    id: 1,
    label: "Visual Examination",
    description: "Image and visual evidence examination",
  },
  {
    id: 2,
    label: "AI Classification",
    description: "Real-versus-AI image classification",
  },
  {
    id: 3,
    label: "Manipulation Inspection",
    description: "Image manipulation and localization analysis",
  },
  {
    id: 4,
    label: "Facial Region Analysis",
    description: "Facial region examination",
  },
  {
    id: 5,
    label: "Context Verification",
    description: "Additional context and identity checks",
  },
  {
    id: 6,
    label: "Final Report Generation",
    description: "Compilation of forensic analysis results",
  },
];

/* ============================================================
   2. WORKFLOW STEPPER
============================================================ */

function Stepper({ current }) {
  const steps = [
    { icon: Upload, label: "Select image" },
    { icon: ScanSearch, label: "Run analysis" },
    { icon: FileCheck2, label: "Review report" },
  ];

  return (
    <ol
      className="mb-6 flex items-center gap-2 overflow-x-auto"
      aria-label="Workflow progress"
    >
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        const Icon = step.icon;

        return (
          <li
            key={step.label}
            className="flex flex-1 items-center gap-2 last:flex-none"
            aria-current={active ? "step" : undefined}
          >
            <span
              className={clsx(
                "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium",
                active
                  ? "border-accent bg-accent/10 text-accent"
                  : done
                    ? "border-accent/40 text-accent"
                    : "border-line text-mute"
              )}
            >
              <Icon size={14} aria-hidden="true" />
              <span className="whitespace-nowrap">
                {index + 1}. {step.label}
              </span>
            </span>

            {index < steps.length - 1 && (
              <span
                className={clsx(
                  "h-px min-w-6 flex-1",
                  done ? "bg-accent/60" : "bg-line"
                )}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ============================================================
   3. REPORT LOADING SKELETON
============================================================ */

function ResultsSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-label="Compiling forensic report"
    >
      <div className="flex items-center gap-3 text-sm text-accent">
        <Loader2 size={16} className="animate-spin" />
        Compiling forensic report...
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-36" />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-[460px]" />
        <Skeleton className="h-[460px]" />
      </div>
    </div>
  );
}

/* ============================================================
   4. BACKEND ANALYSIS PROGRESS
============================================================ */

function AnalysisPipeline({
  selected,
  progress,
  completedStages,
  skippedStages,
  activityLog,
}) {
  const currentStage = Number(progress.stage) || 0;

  const processedCount = new Set([
    ...completedStages,
    ...skippedStages,
  ]).size;

  const progressPercentage = Math.round(
    (processedCount / PIPELINE_STAGES.length) * 100
  );

  const currentStageInfo = PIPELINE_STAGES.find(
    (stage) => stage.id === currentStage
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Step 2 · Live forensic examination"
        title="Examining your image"
        description="Your image is being processed by the configured forensic analysis service. Progress updates are received from the backend."
      />

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line p-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">
                Image inspection
              </h3>
              <p className="mt-1 truncate text-xs text-mute">
                {selected?.fileName || "Uploaded image"}
              </p>
            </div>

            <Badge tone="info">PROCESSING</Badge>
          </div>

          <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden bg-black p-5">
            {selected?.src ? (
              <img
                src={selected.src}
                alt="Image undergoing forensic examination"
                className="max-h-[420px] max-w-full rounded-lg object-contain"
                draggable={false}
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-mute">
                <ImageIcon size={32} />
                <span className="text-xs">
                  Image preview unavailable
                </span>
              </div>
            )}

            <div
              className="pointer-events-none absolute inset-x-0 h-0.5 animate-forensic-scan"
              style={{
                background: "var(--accent)",
                boxShadow: "0 0 15px var(--accent)",
              }}
              aria-hidden="true"
            />

            <div
              className="pointer-events-none absolute inset-4 border border-accent/40"
              aria-hidden="true"
            />

            <span className="absolute left-5 top-5 text-[10px] font-mono text-accent">
              IMAGE ANALYSIS
            </span>

            <span className="absolute bottom-5 right-5 text-[10px] font-mono text-accent">
              {currentStageInfo
                ? `STAGE ${currentStage}/${PIPELINE_STAGES.length}`
                : "PROCESSING"}
            </span>
          </div>

          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-mute">
                Processed examination stages
              </span>
              <span className="font-mono font-semibold text-accent">
                {processedCount}/{PIPELINE_STAGES.length}
              </span>
            </div>

            <div
              className="h-2 overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-valuenow={progressPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Processed examination stages"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-500"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            <div className="flex items-start gap-2">
              <Loader2
                size={14}
                className="mt-0.5 shrink-0 animate-spin text-accent"
                aria-hidden="true"
              />
              <p
                className="text-sm leading-relaxed text-mute"
                aria-live="polite"
              >
                {progress.message || "Waiting for backend updates..."}
              </p>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">
                Forensic examination pipeline
              </h3>
              <p className="mt-1 text-xs text-mute">
                Backend-reported examination stages
              </p>
            </div>
            <Badge tone="info">LIVE</Badge>
          </div>

          <div className="space-y-3">
            {PIPELINE_STAGES.map((stage) => {
              const completed = completedStages.includes(stage.id);
              const skipped = skippedStages.includes(stage.id);

              const active =
                currentStage === stage.id &&
                progress.status === "running" &&
                !completed &&
                !skipped;

              return (
                <div
                  key={stage.id}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg border p-3 transition-colors",
                    active
                      ? "border-accent bg-accent/5"
                      : completed
                        ? "border-accent/30 bg-accent/5"
                        : "border-line"
                  )}
                  aria-current={active ? "step" : undefined}
                >
                  <div
                    className={clsx(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      completed
                        ? "bg-accent text-on-accent"
                        : active
                          ? "bg-accent/15 text-accent"
                          : "bg-surface-2 text-mute"
                    )}
                  >
                    {completed ? (
                      <CheckCircle2 size={16} />
                    ) : skipped ? (
                      "–"
                    ) : active ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      stage.id
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={clsx(
                        "text-sm font-medium",
                        completed || active ? "text-ink" : "text-mute"
                      )}
                    >
                      {stage.label}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-mute">
                      {stage.description}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {completed && (
                      <Badge tone="success">Complete</Badge>
                    )}
                    {active && (
                      <span className="flex items-center gap-1.5 text-xs text-accent">
                        <Loader2 size={12} className="animate-spin" />
                        Running
                      </span>
                    )}
                    {skipped && (
                      <Badge tone="warning">Skipped</Badge>
                    )}
                    {!completed && !active && !skipped && (
                      <span className="text-xs text-mute">
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="border-b border-line p-4">
          <h3 className="text-sm font-semibold">
            Examination activity log
          </h3>
          <p className="mt-1 text-xs text-mute">
            Messages received from the analysis service
          </p>
        </div>

        <div
          className="max-h-64 space-y-3 overflow-y-auto bg-black/20 p-4 font-mono"
          aria-live="polite"
        >
          {activityLog.length === 0 && (
            <p className="text-xs text-mute">
              Waiting for the first backend event...
            </p>
          )}

          {activityLog.map((event) => (
            <div
              key={event.id}
              className="flex flex-wrap gap-x-3 gap-y-1 text-xs"
            >
              <span className="shrink-0 text-mute">
                {event.time}
              </span>

              <span
                className={clsx(
                  event.status === "completed"
                    ? "text-emerald-400"
                    : event.status === "skipped"
                      ? "text-amber-400"
                      : event.status === "error"
                        ? "text-danger"
                        : "text-accent"
                )}
              >
                [{String(event.status || "update").toUpperCase()}]
              </span>

              <span className="min-w-0 break-words text-ink">
                {event.message}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <p className="text-center text-xs text-mute">
        Please keep this page open while the forensic examination is running.
      </p>
    </div>
  );
}

/* ============================================================
   5. BACKEND ERROR DISPLAY
============================================================ */

function AnalysisError({ error, onRetry, onBack }) {
  return (
    <Panel className="p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-danger/30 bg-danger/10 text-danger">
          <AlertTriangle size={19} />
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-danger">
            Image analysis failed
          </h3>

          <p className="mt-1 break-words text-sm leading-relaxed text-mute">
            {error}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={RotateCcw}
              onClick={onRetry}
            >
              Retry analysis
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Upload}
              onClick={onBack}
            >
              Choose another image
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* ============================================================
   6. MAIN NEW ANALYSIS PAGE
============================================================ */

export default function NewAnalysis() {
  const {
    route,
    navigate,
    history,
    addAnalysis,
    toast,
    pushActivity,
    registerOriginalFile,
    getOriginalFile,
    loadOriginalFile,
  } = useApp();

  const [selected, setSelected] = useState(null);
  const [uploadKey, setUploadKey] = useState(0);
  const [publicFigureName, setPublicFigureName] = useState("");

  const [apiStatus, setApiStatus] = useState("idle");
  const [apiError, setApiError] = useState("");

  const [analysisProgress, setAnalysisProgress] = useState({
    stage: 0,
    status: "idle",
    message: "Waiting to start...",
  });

  const [completedStages, setCompletedStages] = useState([]);
  const [skippedStages, setSkippedStages] = useState([]);
  const [activityLog, setActivityLog] = useState([]);

  const [revealing, setRevealing] = useState(false);

  const [originalImageStatus, setOriginalImageStatus] =
    useState("idle");

  const analysisRequestRef = useRef(false);
  const [tab, setTab] = useState("classification");

  const revealTimer = useRef(null);

  const analyses = Array.isArray(history) ? history : [];

  /* ---------- Timer cleanup ---------- */

  useEffect(() => {
    return () => {
      if (revealTimer.current) {
        clearTimeout(revealTimer.current);
      }
    };
  }, []);

  /* ---------- Current saved analysis ---------- */

  const openEntry = useMemo(() => {
    const openId = route?.params?.open;

    if (!openId) {
      return null;
    }

    return (
      analyses.find(
        (entry) => String(entry.id) === String(openId)
      ) || null
    );
  }, [analyses, route?.params?.open]);

  /* ---------- Automatically restore original image ---------- */

  useEffect(() => {
    if (!openEntry) {
      setOriginalImageStatus("idle");
      return;
    }

    let cancelled = false;

    const restoreSavedImage = async () => {
      const existingFile = getOriginalFile(openEntry.id);

      if (existingFile) {
        setOriginalImageStatus("available");
        return;
      }

      setOriginalImageStatus("loading");

      try {
        const restoredFile = await loadOriginalFile(openEntry.id);

        if (cancelled) {
          return;
        }

        setOriginalImageStatus(
          restoredFile ? "available" : "missing"
        );
      } catch (error) {
        console.error(
          "Unable to restore saved original image:",
          error
        );

        if (!cancelled) {
          setOriginalImageStatus("missing");
        }
      }
    };

    restoreSavedImage();

    return () => {
      cancelled = true;
    };
  }, [
    openEntry?.id,
    getOriginalFile,
    loadOriginalFile,
  ]);

  /* ---------- Workflow phase ---------- */

  const phase =
    apiStatus === "running"
      ? "running"
      : revealing
        ? "revealing"
        : openEntry
          ? "results"
          : "select";

  /* ---------- Reset upload and workflow state ---------- */

  const resetSelection = () => {
    if (revealTimer.current) {
      clearTimeout(revealTimer.current);
      revealTimer.current = null;
    }

    setSelected(null);
    setUploadKey((previous) => previous + 1);
    setPublicFigureName("");

    setApiStatus("idle");
    setApiError("");

    setAnalysisProgress({
      stage: 0,
      status: "idle",
      message: "Waiting to start...",
    });

    setCompletedStages([]);
    setSkippedStages([]);
    setActivityLog([]);

    setRevealing(false);
    setOriginalImageStatus("idle");
    setTab("classification");
  };

  /* ---------- Reset when entering a fresh New Analysis route ---------- */

  useEffect(() => {
    if (route?.path === "new" && !route?.params?.open) {
      resetSelection();
    }
  }, [route?.path, route?.params?.open]);

  /* ---------- Clear selected upload only ---------- */

  const clearSelectedImage = () => {
    setSelected(null);
    setUploadKey((previous) => previous + 1);
    setPublicFigureName("");
  };

  /* ---------- Handle backend progress events ---------- */

  const handleProgressEvent = (event) => {
    if (!event) {
      return;
    }

    const stage = Number(event.stage) || 0;
    const status = event.status || "running";
    const message = event.message || "Processing image...";

    setAnalysisProgress({
      stage,
      status,
      message,
    });

    setActivityLog((previous) => [
      ...previous,
      {
        id: `${Date.now()}-${previous.length}`,
        stage,
        status,
        message,
        time: new Date().toLocaleTimeString(),
      },
    ]);

    if (stage > 0 && status === "completed") {
      setSkippedStages((previous) =>
        previous.filter((item) => item !== stage)
      );

      setCompletedStages((previous) =>
        previous.includes(stage) ? previous : [...previous, stage]
      );
    } else if (stage > 0 && status === "skipped") {
      setCompletedStages((previous) =>
        previous.filter((item) => item !== stage)
      );

      setSkippedStages((previous) =>
        previous.includes(stage) ? previous : [...previous, stage]
      );
    }
  };

  /* ==========================================================
     7. START ACTUAL FASTAPI ANALYSIS
  ========================================================== */

  const startAnalysis = async () => {
    if (
      analysisRequestRef.current ||
      apiStatus === "running"
    ) {
      return;
    }

    if (
      !selected ||
      selected.kind !== "upload" ||
      !selected.file
    ) {
      toast({
        type: "warning",
        title: "Upload an image",
        message:
          "Please select an image from your computer before starting analysis.",
      });

      return;
    }

    analysisRequestRef.current = true;

    setApiStatus("running");
    setApiError("");
    setRevealing(false);

    setAnalysisProgress({
      stage: 0,
      status: "running",
      message: "Preparing image for examination...",
    });

    setCompletedStages([]);
    setSkippedStages([]);
    setActivityLog([]);

    toast({
      type: "info",
      title: "Analysis started",
      message:
        "Your image is being examined by the forensic analysis service.",
    });

    try {
      // 1. Send the original uploaded file to FastAPI.
      const result = await analyzeImageStream(
        selected.file,
        handleProgressEvent,
        publicFigureName.trim() || null
      );

      // 2. Adapt the actual backend response.
      const entry = adaptAnalysisResult(result, selected);

      if (!entry || !entry.id) {
        throw new Error(
          "The backend returned an invalid analysis result."
        );
      }

      // 3. Save the original uploaded image in IndexedDB.
      let imageSavedPersistently = false;

      try {
        await saveOriginalImage(entry.id, selected.file);
        imageSavedPersistently = true;
      } catch (storageError) {
        /*
         * The backend analysis is still valid even if browser
         * storage is unavailable or the storage quota is full.
         * Keep the image in memory for the current session.
         */
        console.error(
          "Could not persist the original image:",
          storageError
        );

        toast({
          type: "warning",
          title: "Image storage unavailable",
          message:
            "The report will be saved, but the original image may not be available after refreshing this page.",
        });
      }

      // 4. Register the image in the in-memory caches.
      imageRegistry.set(entry.id, selected.src);
      registerOriginalFile(entry.id, selected.file);

      // 5. Save the completed analysis in application history.
      const analysisSaved = addAnalysis(entry);

      if (!analysisSaved) {
        throw new Error(
          "The analysis result could not be saved to history."
        );
      }

      // 6. Prepare the report view.
      setTab("classification");

      setAnalysisProgress((previous) => ({
        ...previous,
        status: "completed",
        message: "Forensic examination completed. Preparing report...",
      }));

      /*
       * Change apiStatus before starting the report transition.
       * This prevents the progress component from remaining visible.
       */
      setApiStatus("success");
      setRevealing(true);

      if (typeof pushActivity === "function") {
        pushActivity(
          "analysis",
          `Image analysis completed for ${entry.fileName}`
        );

        if (imageSavedPersistently) {
          pushActivity(
            "storage",
            `Original image saved persistently for ${entry.fileName}`
          );
        }
      }

      toast({
        type: "success",
        title: "Analysis complete",
        message: imageSavedPersistently
          ? `${entry.fileName} — forensic report and original image saved successfully.`
          : `${entry.fileName} — forensic report generated successfully.`,
      });

      // 7. Navigate to the saved report after a short transition.
      revealTimer.current = window.setTimeout(() => {
        setRevealing(false);
        revealTimer.current = null;

        navigate("new", { open: entry.id });
      }, 500);
    } catch (error) {
      console.error("VeriSight analysis failed:", error);

      const message =
        error?.message ||
        "Unable to analyse the uploaded image.";

      setApiError(message);

      setAnalysisProgress((previous) => ({
        ...previous,
        status: "error",
        message,
      }));

      setApiStatus("error");
      setRevealing(false);

      toast({
        type: "error",
        title: "Analysis failed",
        message,
      });
    } finally {
      analysisRequestRef.current = false;
    }
  };

  /* ==========================================================
     8. EXPORT ACTUAL FORENSIC REPORT
  ========================================================== */

  const exportReport = () => {
    const entry = openEntry;

    if (!entry) {
      toast({
        type: "error",
        title: "Report unavailable",
        message: "There is no analysis report to export.",
      });

      return;
    }

    const report = {
      reportType: "VeriSight Image Forensic Report",
      reportVersion: "1.0",
      disclaimer:
        "Model-generated forensic findings are analytical indicators, not definitive proof of image authenticity or manipulation.",
      fileName: entry.fileName,
      analysisId: entry.id,
      analysisEngine: entry.analysisEngine,
      analysedAt: entry.createdAt,
      visualExamination: entry.visualExamination,
      classifiers: entry.classifiers,
      localization: entry.localization,
      facialRegions: entry.facialRegions,
      faceDetection: entry.faceDetection,
      identity: entry.identity,
      findings: entry.findings,
      explanation: entry.explanation,
      context: entry.context,
    };

    const blob = new Blob(
      [JSON.stringify(report, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    const safeFileName = (
      entry.fileName || "image-analysis"
    ).replace(/\.[^.]+$/, "");

    anchor.href = url;
    anchor.download = `verisight-report-${safeFileName}.json`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (typeof pushActivity === "function") {
      pushActivity(
        "export",
        `Forensic report exported for ${entry.fileName}`
      );
    }

    toast({
      type: "success",
      title: "Report exported",
      message: "The forensic analysis report was saved as JSON.",
    });
  };

  /* ==========================================================
     9. RUNNING ANALYSIS
  ========================================================== */

  if (phase === "running") {
    return (
      <AnalysisPipeline
        selected={selected}
        progress={analysisProgress}
        completedStages={completedStages}
        skippedStages={skippedStages}
        activityLog={activityLog}
      />
    );
  }

  /* ==========================================================
     10. FAILED ANALYSIS
  ========================================================== */

  if (apiStatus === "error" && !openEntry) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Step 2 · Analysis error"
          title="Analysis interrupted"
          description="The forensic examination could not be completed."
        />

        <AnalysisError
          error={apiError}
          onRetry={startAnalysis}
          onBack={resetSelection}
        />
      </div>
    );
  }

  /* ==========================================================
     11. REPORT COMPILATION
  ========================================================== */

  if (phase === "revealing") {
    return (
      <div>
        <PageHeader
          eyebrow="Step 3 · Report"
          title="Generating forensic report..."
        />
        <ResultsSkeleton />
      </div>
    );
  }

  /* ==========================================================
     12. DISPLAY COMPLETED ANALYSIS
  ========================================================== */

  if (phase === "results") {
    const entry = openEntry;

    const originalFileAvailable =
      originalImageStatus === "available" ||
      Boolean(getOriginalFile(entry.id));

    const originalImageLoading =
      originalImageStatus === "loading";

    const contextSources = Array.isArray(entry.context?.sources)
      ? entry.context.sources
      : [];

    return (
      <div key={entry.id}>
        <PageHeader
          eyebrow="Step 3 · Forensic report"
          title={entry.fileName || "Image analysis"}
          description={`Analysed ${formatDate(entry.createdAt)}`}
          actions={
            <>
              <Button
                variant="secondary"
                icon={Download}
                onClick={exportReport}
              >
                Export JSON
              </Button>

              <Button
                variant="secondary"
                icon={HistoryIcon}
                onClick={() => navigate("history")}
              >
                History
              </Button>

              <Button
                variant="primary"
                icon={Plus}
                onClick={() => {
                  resetSelection();
                  navigate("new");
                }}
              >
                Analyze another
              </Button>
            </>
          }
        />

        <div className="space-y-5">
          {originalImageLoading && (
            <Panel className="border border-accent/30 bg-accent/5 p-3">
              <div className="flex items-center gap-2">
                <Loader2
                  size={16}
                  className="animate-spin text-accent"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-mute">
                  Restoring the original image from browser storage...
                </p>
              </div>
            </Panel>
          )}

          {!originalFileAvailable && !originalImageLoading && (
            <Panel className="border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  size={16}
                  className="mt-0.5 shrink-0 text-amber-500"
                  aria-hidden="true"
                />

                <p className="text-xs leading-relaxed text-mute">
                  The original image is not available in persistent
                  browser storage. Your saved forensic report remains
                  accessible, but detailed region examination requires
                  the original image. Re-upload it from Analysis History
                  to restore this feature.
                </p>
              </div>
            </Panel>
          )}

          <InspectionWorkspace analysis={entry} />

          <Panel className="overflow-hidden">
            <Tabs
              value={tab}
              onChange={setTab}
              ariaLabel="Report sections"
              tabs={[
                {
                  id: "classification",
                  label: "Classification & metadata",
                  icon: Layers,
                },
                {
                  id: "explanation",
                  label: "Explanation",
                  icon: Sparkles,
                },
                {
                  id: "context",
                  label: "Context verification",
                  icon: Newspaper,
                  badge: contextSources.length,
                },
              ]}
            />

            <div
              role="tabpanel"
              aria-labelledby={`tab-${tab}`}
              key={tab}
              className="fade-up"
            >
              {tab === "classification" && (
                <ClassificationPanel analysis={entry} />
              )}

              {tab === "explanation" && (
                <ExplanationPanel analysis={entry} />
              )}

              {tab === "context" && (
                <ContextPanel analysis={entry} />
              )}
            </div>
          </Panel>
        </div>
      </div>
    );
  }

  /* ============================================================
     13. IMAGE SELECTION
  ============================================================ */

  return (
    <div>
      <PageHeader
        eyebrow="Step 1 · Select an image"
        title="New analysis"
        description="Upload an image for AI-based authenticity classification, manipulation inspection, and visual forensic analysis."
      />


      <ImageUpload
        key={uploadKey}
        value={selected}
        onChange={setSelected}
        onRemove={clearSelectedImage}
        onAnalyze={startAnalysis}
      />

      <p className="mt-4 flex items-center gap-2 text-xs text-mute">
        <Clock size={13} aria-hidden="true" />
        Analysis time may vary depending on image size and model processing.
      </p>
    </div>
  );
}
