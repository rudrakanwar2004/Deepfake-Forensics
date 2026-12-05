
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

import { analyzeImageStream , verifyImageContext } from "../services/api.js";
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
    <>
      <style>{`
        @keyframes veriScanSweep {
          0% { transform: translate3d(0, 0, 0); opacity: .92; }
          8% { opacity: 1; }
          92% { opacity: 1; }
          100% { transform: translate3d(0, 520%, 0); opacity: .92; }
        }
        @keyframes veriScanPulse {
          0%, 100% { opacity: .48; filter: blur(24px); }
          50% { opacity: .78; filter: blur(32px); }
        }
        @keyframes veriMeshDrift {
          0% { background-position: 0 0, 0 0; }
          100% { background-position: 0 34px, 34px 0; }
        }
        @keyframes veriContourPulse {
          0%, 100% { opacity: .22; }
          50% { opacity: .48; }
        }
        @media (prefers-reduced-motion: reduce) {
          .veri-scan-beam, .veri-mesh-drift, .veri-contour-pulse { animation: none !important; }
        }
      `}</style>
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

          <div className="relative isolate flex min-h-[380px] items-center justify-center overflow-hidden border-y border-cyan-300/15 bg-[#050a15] p-6 shadow-[inset_0_0_65px_rgba(0,0,0,0.75)] sm:min-h-[430px]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(34,211,238,0.11),transparent_48%),radial-gradient(ellipse_at_75%_15%,rgba(139,92,246,0.13),transparent_42%)]" />
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(80,190,220,0.10) 1px,transparent 1px),linear-gradient(90deg,rgba(80,190,220,0.10) 1px,transparent 1px)",
                backgroundSize: "34px 34px",
                maskImage: "radial-gradient(ellipse at center,black 25%,transparent 82%)",
              }}
            />

            {selected?.src ? (
              <div
                className="relative z-[1] w-full max-w-[760px] overflow-hidden rounded-xl border border-cyan-200/25 bg-[#080e1b] p-1.5 shadow-[0_28px_75px_rgba(0,0,0,0.65),0_0_35px_rgba(34,211,238,0.12)]"
                style={{
                  transform: "perspective(1100px) rotateX(1.2deg) rotateY(-1.5deg)",
                  transformStyle: "preserve-3d",
                }}
              >
                <div className="pointer-events-none absolute inset-0 z-[2] rounded-xl border border-white/10" />
                <img
                  src={selected.src}
                  alt="Image undergoing forensic examination"
                  className="relative z-[1] block max-h-[420px] w-full rounded-lg object-contain"
                  draggable={false}
                  style={{
                    filter: "saturate(1.04) contrast(1.035)",
                    boxShadow: "0 18px 55px rgba(0,0,0,.42)",
                  }}
                />

                <div className="pointer-events-none absolute inset-1 z-[3] rounded-lg bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(2,8,20,0.42)_100%)]" />
                <div
                  className="veri-mesh-drift pointer-events-none absolute inset-1 z-[4] rounded-lg opacity-35"
                  style={{
                    backgroundImage:
                      "linear-gradient(rgba(103,232,249,.24) 1px,transparent 1px),linear-gradient(90deg,rgba(103,232,249,.24) 1px,transparent 1px)",
                    backgroundSize: "34px 34px",
                    maskImage: "radial-gradient(ellipse at center, black 24%, rgba(0,0,0,.75) 68%, transparent 100%)",
                    animation: "veriMeshDrift 8s linear infinite",
                  }}
                />

                {/* Fine contour mesh for a computer-vision / depth-map feel */}
                <svg
                  className="veri-contour-pulse pointer-events-none absolute inset-1 z-[4] h-[calc(100%-8px)] w-[calc(100%-8px)] rounded-lg"
                  viewBox="0 0 1000 560"
                  preserveAspectRatio="none"
                  fill="none"
                  aria-hidden="true"
                  style={{ animation: "veriContourPulse 3.8s ease-in-out infinite" }}
                >
                  <g stroke="rgba(103,232,249,.58)" strokeWidth="1.15">
                    <path d="M40 355 C145 280 210 290 295 340 S445 420 535 335 S700 245 835 305 S930 345 970 300" />
                    <path d="M35 390 C150 315 225 325 310 375 S455 450 550 370 S720 280 850 340 S930 380 970 335" />
                    <path d="M65 425 C175 350 245 360 330 410 S470 480 565 405 S735 315 865 375 S940 415 970 370" />
                    <path d="M105 460 C205 390 270 395 350 440 S490 510 585 440 S755 350 880 410 S945 445 970 405" />
                    <path d="M160 70 C245 110 275 155 315 210 S390 285 465 260 S590 185 680 220 S815 290 930 235" opacity=".55" />
                  </g>
                  <g fill="rgba(165,243,252,.88)">
                    <circle cx="295" cy="340" r="3" />
                    <circle cx="535" cy="335" r="3" />
                    <circle cx="835" cy="305" r="3" />
                    <circle cx="550" cy="370" r="2.5" />
                    <circle cx="865" cy="375" r="2.5" />
                  </g>
                </svg>

                {/* Bright full-frame volumetric scan with a feathered beam edge */}
                <div
                  className="veri-scan-beam pointer-events-none absolute inset-x-0 -top-[24%] z-[5] h-[24%]"
                  style={{
                    animation: "veriScanSweep 4.8s cubic-bezier(.45,0,.55,1) infinite",
                    background:
                      "linear-gradient(to bottom, transparent 0%, rgba(34,211,238,.025) 16%, rgba(34,211,238,.12) 48%, rgba(103,232,249,.22) 72%, rgba(34,211,238,.12) 88%, transparent 100%)",
                    filter: "blur(8px)",
                    mixBlendMode: "screen",
                  }}
                  aria-hidden="true"
                >
                  <div
                    className="absolute inset-x-[-5%] bottom-[-38px] h-28 rounded-[50%] bg-cyan-300/25 blur-[34px]"
                    style={{ animation: "veriScanPulse 2.8s ease-in-out infinite" }}
                  />

                  {/* Bright scan edge with softened ends: no abrupt rectangular cutoff */}
                  <div
                    className="absolute inset-x-[-2%] bottom-[13%] h-[3px] rounded-full"
                    style={{
                      background:
                        "linear-gradient(90deg, transparent 0%, rgba(103,232,249,.45) 7%, rgba(207,250,254,.96) 32%, #ecfeff 50%, rgba(207,250,254,.96) 68%, rgba(103,232,249,.45) 93%, transparent 100%)",
                      boxShadow:
                        "0 0 5px rgba(207,250,254,.95), 0 0 14px rgba(34,211,238,.9), 0 0 34px rgba(34,211,238,.62), 0 0 65px rgba(34,211,238,.32)",
                      filter: "blur(1.2px)",
                    }}
                  />
                  <div
                    className="absolute inset-x-[3%] bottom-[4%] h-12"
                    style={{
                      background:
                        "radial-gradient(ellipse at 50% 0%, rgba(165,243,252,.32), rgba(34,211,238,.13) 42%, transparent 78%)",
                      filter: "blur(15px)",
                    }}
                  />
                </div>

                {/* Ambient scanner glow behind the image */}
                <div
                  className="pointer-events-none absolute -inset-x-4 top-[15%] z-[2] h-[70%] rounded-full bg-cyan-400/[0.035] blur-3xl"
                  aria-hidden="true"
                />

                <div className="pointer-events-none absolute inset-4 z-[6]">
                  <span className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-cyan-300/90 shadow-[-2px_-2px_12px_rgba(34,211,238,.25)]" />
                  <span className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-cyan-300/90" />
                  <span className="absolute bottom-0 left-0 h-6 w-6 border-b-2 border-l-2 border-cyan-300/90" />
                  <span className="absolute bottom-0 right-0 h-6 w-6 border-b-2 border-r-2 border-cyan-300/90" />
                </div>
              </div>
            ) : (
              <div className="relative z-[1] flex flex-col items-center gap-2 text-mute">
                <ImageIcon size={32} />
                <span className="text-xs">Image preview unavailable</span>
              </div>
            )}

            <div
              className="pointer-events-none absolute inset-4 rounded-xl border border-cyan-300/15 shadow-[inset_0_0_45px_rgba(34,211,238,0.045)]"
              aria-hidden="true"
            />
            <span className="absolute left-6 top-6 z-10 rounded bg-[#06111d]/75 px-2 py-1 text-[9px] font-mono tracking-[0.14em] text-cyan-300/90 backdrop-blur">
              LIVE IMAGE ANALYSIS
            </span>
            <span className="absolute bottom-6 right-6 z-10 rounded bg-[#06111d]/75 px-2 py-1 text-[9px] font-mono tracking-[0.12em] text-cyan-300/90 backdrop-blur">
              {currentStageInfo
                ? `STAGE ${currentStage}/${PIPELINE_STAGES.length}`
                : "SCANNING"}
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
                    "group flex items-center gap-3 rounded-xl border p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-violet-300/25 hover:bg-white/[0.025]",
                    active
                      ? "border-cyan-300/35 bg-cyan-300/[0.07] shadow-[0_0_24px_rgba(34,211,238,0.06)]"
                      : completed
                        ? "border-emerald-300/20 bg-emerald-300/[0.045]"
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
          className="max-h-64 space-y-3 overflow-y-auto rounded-b-xl bg-[#080e1b]/80 p-4 font-mono shadow-inner shadow-black/30"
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
    </>
  );
}

/* ============================================================
   5. BACKEND ERROR DISPLAY
============================================================ */

function AnalysisError({ error, onRetry, onBack }) {
  return (
    <Panel className="overflow-hidden border border-rose-400/20 bg-[#111827]/85 p-5 shadow-[0_20px_55px_rgba(0,0,0,0.22)] backdrop-blur-xl">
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

  const [originalImageStatus, setOriginalImageStatus] = useState("idle");

  // Google Cloud Vision context verification
  const [contextResult, setContextResult] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState("");
  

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

  /* ---------- Reset context verification when report changes ---------- */

useEffect(() => {
  setContextResult(null);
  setContextError("");
  setContextLoading(false);
}, [openEntry?.id]);

/* ==========================================================
   GOOGLE CLOUD VISION CONTEXT VERIFICATION
========================================================== */

const handleVerifyContext = async (forceRefresh = false) => {
  if (!openEntry?.id) {
    setContextError("No saved analysis is currently selected.");
    return;
  }

  if (contextLoading) {
    return;
  }

  setContextLoading(true);
  setContextError("");

  try {
    /*
     * Always use the original uploaded image.
     * Do not use the processed image or a preview URL.
     */

    let originalFile = getOriginalFile(openEntry.id);

    // Restore the original file from IndexedDB if necessary.
    if (!originalFile) {
      originalFile = await loadOriginalFile(openEntry.id);
    }

    if (!originalFile) {
      throw new Error(
        "Original image unavailable. Please re-upload the image from Analysis History."
      );
    }

    // Call the separate Google Cloud Vision endpoint.
    const result = await verifyImageContext(
      originalFile,
      forceRefresh
    );

    if (!result) {
      throw new Error(
        "Google Cloud Vision returned an empty response."
      );
    }

    setContextResult(result);

    if (result.status !== "success") {
      throw new Error(
        result.message ||
        result.detail ||
        "Context verification could not be completed."
      );
    }

    toast({
      type: "success",
      title: "Context verification complete",
      message: result.cached
        ? "Retrieved previously cached verification results."
        : "Google Cloud Vision successfully examined the image.",
    });

  } catch (error) {
    console.error(
      "Google Cloud Vision verification failed:",
      error
    );

    setContextError(
      error?.message || "Unable to verify image context."
    );

    toast({
      type: "error",
      title: "Context verification failed",
      message:
        error?.message ||
        "Unable to contact the context verification service.",
    });

  } finally {
    setContextLoading(false);
  }
};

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

    setContextResult(null);
    setContextLoading(false);
    setContextError("");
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
      <div className="relative isolate space-y-5">
        <div className="pointer-events-none absolute -right-16 -top-10 -z-10 h-72 w-72 rounded-full bg-rose-500/[0.07] blur-[100px]" />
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
      <div className="relative isolate space-y-5">
        <div className="pointer-events-none absolute -right-16 -top-10 -z-10 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[100px]" />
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
      <div key={entry.id} className="relative isolate space-y-5">
        <div className="pointer-events-none absolute -right-16 top-0 -z-10 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[100px]" />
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

        <div className="space-y-5 [&>*]:animate-[fadeUp_450ms_ease_both]">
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
                <ContextPanel
                  analysis={entry}
                  contextResult={contextResult}
                  contextLoading={contextLoading}
                  contextError={contextError}
                  onVerifyContext={handleVerifyContext}
                  embedded
                />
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
    <div className="veri-new-page relative isolate min-h-full space-y-6">
      <style>{`
        .veri-new-page {
          --veri-cyan: #18e8f4;
          --veri-violet: #a855f7;
          color: #e7f2ff;
        }
        .veri-new-page .veri-heading-accent {
          background: linear-gradient(102deg,#38f3ff 0%,#20c9f4 24%,#5685ff 55%,#a66bff 78%,#e18bff 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: drop-shadow(0 3px 20px rgba(72,155,255,.24));
        }
        .veri-new-page .veri-hero-art {
          position: relative;
          height: 230px;
          min-width: 280px;
          overflow: visible;
          align-items: center;
          justify-content: center;
        }
        .veri-new-page .veri-hero-image {
          display: block;
          width: min(120%, 390px);
          max-width: none;
          height: 120%;
          object-fit: contain;
          filter: drop-shadow(0 16px 24px rgba(0,0,0,.24));
          user-select: none;
        }
        .veri-new-page .veri-photo-card {
          position:absolute; right:12%; top:8px; width:220px; height:142px;
          border:1px solid rgba(103,232,249,.72); border-radius:17px;
          transform:rotate(-8deg) rotateY(-13deg);
          background:
            linear-gradient(145deg,rgba(9,20,45,.05),rgba(7,11,28,.55)),
            radial-gradient(ellipse at 25% 18%,#ff9b85 0%,#c25b8c 22%,transparent 44%),
            linear-gradient(155deg,#263d72 35%,#111d3a 36%,#6179a6 58%,#15213e 59%);
          box-shadow:0 20px 55px rgba(0,0,0,.38),0 0 32px rgba(34,211,238,.15);
        }
        .veri-new-page .veri-photo-card:before {
          content:""; position:absolute; inset:0; border-radius:inherit;
          background:linear-gradient(145deg,transparent 38%,rgba(5,12,29,.6)),
            repeating-linear-gradient(0deg,transparent 0 17px,rgba(103,232,249,.08) 18px),
            repeating-linear-gradient(90deg,transparent 0 17px,rgba(103,232,249,.08) 18px);
        }
        .veri-new-page .veri-photo-card:after {
          content:""; position:absolute; left:50%; top:-4%; height:108%; width:2px;
          background:#f0abfc; box-shadow:0 0 12px #d946ef,0 0 26px #c084fc;
          transform:rotate(24deg);
        }
        .veri-new-page .veri-fingerprint {
          position:absolute; right:3%; bottom:0; z-index:2; width:76px;height:76px;
          display:grid;place-items:center;border:1px solid rgba(103,232,249,.35);
          border-radius:20px;background:linear-gradient(145deg,#172b55,#211a48);
          color:#22e6f3;box-shadow:0 14px 35px #030712aa,0 0 25px #7c3aed33;
        }
        .veri-new-page .veri-upload-shell {
          grid-column:1; grid-row:2;
          position:relative; min-height:390px; overflow:hidden;
          border-radius:22px; padding:2px;
          background:linear-gradient(115deg,#00e5ef,#2575ff 48%,#c044ff);
          box-shadow:0 0 24px rgba(0,225,245,.16),0 0 55px rgba(168,85,247,.13);
        }
        .veri-new-page .veri-upload-shell > .veri-upload-component {
          height:100%; border-radius:20px; overflow:hidden;
        }
        .veri-new-page .veri-pipeline {
          grid-column:2; grid-row:1 / span 2; align-self:start;
          margin-top:14px;
        }
        .veri-new-page .veri-stage {
          display:flex;align-items:center;gap:12px;min-height:68px;padding:11px 12px;
          border:1px solid rgba(107,140,190,.2);border-radius:14px;
          background:linear-gradient(110deg,rgba(24,42,70,.82),rgba(17,23,49,.88));
          transition:border-color .2s,transform .2s,background .2s;
        }
        .veri-new-page .veri-stage:hover {
          transform:translateX(3px);border-color:rgba(34,211,238,.48);
          background:linear-gradient(110deg,rgba(18,57,77,.85),rgba(34,25,68,.9));
        }
        @media(max-width:1100px) {
          .veri-new-page .veri-top-grid { grid-template-columns:1fr !important; }
          .veri-new-page .veri-pipeline { grid-column:1; grid-row:auto; }
        .veri-new-page .veri-upload-shell { grid-column:1; grid-row:auto; }
          .veri-new-page .veri-hero-art { display:none; }
        }
        /* Light theme: preserve the dark-mode design while making this page readable in light mode. */
        .light .veri-new-page { color: #102039; }
        .light .veri-new-page > .veri-top-grid > div h1 { color: #102039 !important; }
        .light .veri-new-page > .veri-top-grid > div p { color: #52647d !important; }
        .light .veri-new-page .veri-heading-accent {
          background: linear-gradient(102deg,#087f9b 0%,#168fcb 28%,#5366df 62%,#8650d8 84%,#a34dbd 100%);
          -webkit-background-clip: text; background-clip: text; color: transparent !important;
          filter: drop-shadow(0 2px 10px rgba(65,105,210,.12));
        }
        /* Light mode: give the forensic pipeline a defined blue-grey surface
           so it stays visually grounded instead of appearing almost white. */
        .light .veri-new-page .veri-pipeline {
          background: linear-gradient(145deg,#dce7f3 0%,#d3deed 100%) !important;
          border-color: rgba(48,78,120,.24) !important;
          box-shadow: 0 16px 42px rgba(35,65,105,.16), inset 0 1px 0 rgba(255,255,255,.62) !important;
        }
        .light .veri-new-page .veri-pipeline h2 { color: #12233d !important; }
        .light .veri-new-page .veri-pipeline > div + p { color: #4d617c !important; }
        .light .veri-new-page .veri-stage {
          background: linear-gradient(110deg,#e8eff8 0%,#dfe8f5 100%);
          border-color: rgba(55,86,130,.22);
          box-shadow: 0 5px 14px rgba(35,65,105,.075), inset 0 1px 0 rgba(255,255,255,.7);
        }
        .light .veri-new-page .veri-stage:hover {
          background: linear-gradient(110deg,#d9f1f7 0%,#e8e1f8 100%);
          border-color: rgba(10,140,168,.42);
        }
        /* Darken the pipeline pictograms in light mode for clear contrast. */
        .light .veri-new-page .veri-stage > span:nth-child(2) {
          color: #087f9b !important;
          background: linear-gradient(135deg,#bcecf2 0%,#c9d7fb 100%) !important;
          border-color: rgba(8,127,155,.34) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.72), 0 4px 12px rgba(35,88,145,.12) !important;
        }
        .light .veri-new-page .veri-stage > span:nth-child(2) svg {
          color: #087f9b !important;
          stroke: currentColor !important;
          stroke-width: 2.25px;
          opacity: 1 !important;
        }
        .light .veri-new-page .veri-stage > span:nth-child(3) > span:first-child { color: #152743 !important; }
        .light .veri-new-page .veri-stage > span:nth-child(3) > span:last-child { color: #61728a !important; }
        .light .veri-new-page > p { color: #5b6d85 !important; }
        .light .veri-new-page .veri-upload-shell {
          box-shadow: 0 12px 32px rgba(40,105,160,.10),0 8px 30px rgba(130,75,220,.08);
        }
        @media(prefers-reduced-motion:reduce) {
          .veri-new-page * { scroll-behavior:auto !important; transition:none !important; }
        }
      `}</style>

      <div className="veri-top-grid grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-4">
            <div className="max-w-[650px]">
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-50 sm:text-5xl">
                New <span className="veri-heading-accent">Analysis</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                Upload an image for AI-based authenticity classification, manipulation inspection, and visual forensic analysis.
              </p>
              <div className="mt-5 h-1 w-14 rounded-full bg-gradient-to-r from-cyan-300 to-violet-500 shadow-[0_0_18px_rgba(34,211,238,.6)]" />
            </div>
            <div className="veri-hero-art hidden flex-1 md:flex" aria-hidden="true">
              <img
                src="/verisight-forensic-hero.png"
                alt=""
                className="veri-hero-image"
                draggable="false"
              />
            </div>
          </div>
        </div>

      <section className="veri-upload-shell">
        <ImageUpload
          key={uploadKey}
          value={selected}
          onChange={setSelected}
          onRemove={clearSelectedImage}
          onAnalyze={startAnalysis}
        />
      </section>

        <aside className="veri-pipeline rounded-2xl border border-slate-700/70 bg-[linear-gradient(145deg,rgba(18,29,53,.96),rgba(12,17,36,.97))] p-4 shadow-[0_18px_50px_rgba(0,0,0,.22)] sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-100">
              <ScanSearch size={19} className="text-cyan-300" />
              Forensic Examination
            </h2>
            <span className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-mono text-[10px] font-bold tracking-wider text-cyan-300">PIPELINE</span>
          </div>
          <p className="mb-4 text-sm leading-5 text-slate-400">
            Your uploaded image will be examined through VeriSight's multi-stage forensic pipeline.
          </p>
          <div className="space-y-2">
            {PIPELINE_STAGES.map((stage) => {
              const StageIcon = [ImageIcon, Sparkles, Layers, ScanSearch, Newspaper, FileCheck2][stage.id - 1];
              return (
                <div className="veri-stage" key={stage.id}>
                  <span className="w-6 shrink-0 font-mono text-sm font-bold text-cyan-300">
                    {String(stage.id).padStart(2, "0")}
                  </span>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-300/25 bg-gradient-to-br from-cyan-400/20 to-violet-500/25 text-cyan-200 shadow-[inset_0_0_18px_rgba(34,211,238,.08)]">
                    <StageIcon size={21} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-slate-100">{stage.label}</span>
                    <span className="mt-1 block text-[11px] leading-4 text-slate-400">{stage.description}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </aside>
      </div>


      <p className="flex items-center gap-2 px-1 text-xs text-slate-400">
        <Clock size={13} aria-hidden="true" className="text-cyan-300" />
        Analysis time may vary depending on image size and model processing.
      </p>
    </div>
  );
}
