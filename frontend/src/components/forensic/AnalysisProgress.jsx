
import { useMemo } from "react";
import clsx from "clsx";
import {
  Loader2,
  X,
  RotateCcw,
  AlertTriangle,
  ScanSearch,
  ShieldCheck,
  Image as ImageIcon,
} from "lucide-react";

import Button from "../common/Button.jsx";
import { Panel } from "../common/Panel.jsx";

/* -------------------------------------------------------
   Helpers
------------------------------------------------------- */

const getErrorMessage = (error) => {
  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (
    error &&
    typeof error.message === "string" &&
    error.message.trim()
  ) {
    return error.message;
  }

  return "Something went wrong while examining this image. Please try again.";
};

/* -------------------------------------------------------
   Analysis Progress
------------------------------------------------------- */

export default function AnalysisProgress({
  analysis,
  src,
  aspect = 1.5,
  runner = {},
  onCancel,
  onRestart,
  onRetry,
}) {
  const status = runner?.status || "running";

  const failed = status === "error";
  const completed =
    status === "completed" ||
    status === "success";

  const cancelled =
    status === "cancelled";

  const processing =
    !failed &&
    !completed &&
    !cancelled;

  const fileName =
    analysis?.fileName || "Uploaded image";

  const errorMessage = useMemo(
    () => getErrorMessage(runner?.error),
    [runner?.error]
  );

  const progressMessage =
    typeof runner?.message === "string" &&
    runner.message.trim()
      ? runner.message
      : "Examining the uploaded image...";

  const safeAspect =
    Number.isFinite(Number(aspect)) &&
    Number(aspect) > 0
      ? Number(aspect)
      : 1.5;

  const statusConfig = {
    running: {
      label: "ANALYSING",
      description: "Forensic examination is in progress.",
      icon: Loader2,
    },
    error: {
      label: "FAILED",
      description: "The examination could not be completed.",
      icon: AlertTriangle,
    },
    completed: {
      label: "COMPLETED",
      description: "The examination has been completed.",
      icon: ShieldCheck,
    },
    success: {
      label: "COMPLETED",
      description: "The examination has been completed.",
      icon: ShieldCheck,
    },
    cancelled: {
      label: "CANCELLED",
      description: "The examination was cancelled.",
      icon: X,
    },
  };

  const currentStatus =
    statusConfig[status] || statusConfig.running;

  const StatusIcon = currentStatus.icon;

  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
    >
      {/* -------------------------------------------------
          Left: Image preview and analysis status
      ------------------------------------------------- */}

      <Panel className="overflow-hidden">
        {/* Header */}

        <div className="flex items-center justify-between gap-3 border-b border-line p-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">
              Image examination
            </h2>

            <p className="mt-1 truncate text-xs text-mute">
              {fileName}
            </p>
          </div>

          <span
            className={clsx(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wide",
              failed
                ? "border-danger/30 bg-danger/10 text-danger"
                : completed
                  ? "border-success/30 bg-success/10 text-success"
                  : cancelled
                    ? "border-line bg-soft text-mute"
                    : "border-accent/30 bg-accent/10 text-accent"
            )}
          >
            <StatusIcon
              size={12}
              className={
                processing ? "animate-spin" : ""
              }
            />

            {currentStatus.label}
          </span>
        </div>

        {/* Image preview */}

        <div
          className="relative flex items-center justify-center overflow-hidden bg-black p-5"
          style={{
            aspectRatio: String(safeAspect),
            maxHeight: "60vh",
          }}
        >
          {src ? (
            <img
              src={src}
              alt={`Original uploaded image: ${fileName}`}
              className="h-full w-full object-contain"
              draggable={false}
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-white/50">
              <ImageIcon size={34} />

              <span className="text-xs">
                Image preview unavailable
              </span>
            </div>
          )}

          {/* Scanning indicator */}

          {processing && (
            <>
              <div
                className="pointer-events-none absolute inset-0 border border-accent/30"
                aria-hidden="true"
              />

              <div
                className="pointer-events-none absolute inset-x-0 h-0.5 animate-forensic-scan"
                style={{
                  background: "var(--accent)",
                  boxShadow: "0 0 15px var(--accent)",
                }}
                aria-hidden="true"
              />

              <span className="absolute left-5 top-5 font-mono text-[10px] tracking-wider text-accent">
                FORENSIC INSPECTION
              </span>

              <span className="absolute bottom-5 right-5 font-mono text-[10px] tracking-wider text-accent">
                PROCESSING
              </span>
            </>
          )}

          {completed && (
            <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded-full border border-success/30 bg-black/70 px-3 py-1.5 text-xs text-success">
              <ShieldCheck size={13} />
              Examination complete
            </div>
          )}
        </div>

        {/* Status content */}

        <div className="space-y-4 p-4">
          {failed ? (
            <div
              className="rounded-xl border border-danger/25 bg-danger/5 p-4"
              role="alert"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  size={19}
                  className="mt-0.5 shrink-0 text-danger"
                />

                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-danger">
                    Image analysis failed
                  </h3>

                  <p className="mt-1 break-words text-sm leading-relaxed text-mute">
                    {errorMessage}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={onRetry}
                  disabled={typeof onRetry !== "function"}
                >
                  Retry analysis
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  icon={X}
                  onClick={onRestart}
                  disabled={typeof onRestart !== "function"}
                >
                  Back to selection
                </Button>
              </div>
            </div>
          ) : cancelled ? (
            <div className="rounded-xl border border-line bg-soft p-4">
              <h3 className="text-sm font-semibold">
                Examination cancelled
              </h3>

              <p className="mt-1 text-sm leading-relaxed text-mute">
                The analysis process was stopped before a complete forensic report could be generated.
              </p>

              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={onRestart}
                  disabled={typeof onRestart !== "function"}
                >
                  Start again
                </Button>
              </div>
            </div>
          ) : completed ? (
            <div className="rounded-xl border border-success/25 bg-success/5 p-4">
              <div className="flex items-center gap-2 text-success">
                <ShieldCheck size={18} />

                <h3 className="text-sm font-semibold">
                  Forensic examination completed
                </h3>
              </div>

              <p className="mt-1 text-sm leading-relaxed text-mute">
                The examination has finished. Your forensic results are ready for review.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Loader2
                    size={20}
                    className="animate-spin"
                  />
                </div>

                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">
                    Analysis in progress
                  </h3>

                  <p
                    className="mt-1 text-xs leading-relaxed text-mute"
                    aria-live="polite"
                  >
                    {progressMessage}
                  </p>
                </div>
              </div>

              {/* Indeterminate progress */}

              <div
                className="h-1.5 overflow-hidden rounded-full bg-soft"
                role="progressbar"
                aria-label="Forensic examination in progress"
                aria-valuetext="Processing"
              >
                <div className="h-full w-1/3 animate-progress-indeterminate rounded-full bg-accent" />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={X}
                  onClick={onCancel}
                  disabled={typeof onCancel !== "function"}
                >
                  Cancel analysis
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  icon={RotateCcw}
                  onClick={onRestart}
                  disabled={typeof onRestart !== "function"}
                >
                  Restart
                </Button>
              </div>
            </div>
          )}
        </div>
      </Panel>

      {/* -------------------------------------------------
          Right: Examination information
      ------------------------------------------------- */}

      <div className="space-y-4">
        {/* Uploaded image information */}

        <Panel className="p-4">
          <div className="flex items-center gap-2">
            <ImageIcon
              size={16}
              className="text-accent"
            />

            <h3 className="text-sm font-semibold">
              Submitted image
            </h3>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-mute">
                File name
              </p>

              <p className="mt-1 break-all text-sm font-medium">
                {fileName}
              </p>
            </div>

            <div className="border-t border-line pt-3">
              <p className="text-[10px] font-medium uppercase tracking-wider text-mute">
                Examination status
              </p>

              <p className="mt-1 text-sm font-medium">
                {currentStatus.description}
              </p>
            </div>
          </div>
        </Panel>

        {/* Examination overview */}

        <Panel className="p-4">
          <div className="flex items-center gap-2">
            <ScanSearch
              size={16}
              className="text-accent"
            />

            <h3 className="text-sm font-semibold">
              Forensic examination
            </h3>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-mute">
            VeriSight examines image evidence using its configured forensic analysis pipeline. Results are based on the available model outputs and supporting evidence.
          </p>

          <div className="mt-4 space-y-3">
            {[
              "Visual evidence examination",
              "AI-generated image classification",
              "Manipulation inspection",
              "Facial region analysis",
              "Context verification",
              "Forensic report generation",
            ].map((item, index) => (
              <div
                key={item}
                className="flex items-center gap-3"
              >
                <span
                  className={clsx(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                    completed
                      ? "bg-success/10 text-success"
                      : "bg-soft text-mute"
                  )}
                >
                  {completed ? (
                    <ShieldCheck size={13} />
                  ) : (
                    index + 1
                  )}
                </span>

                <span className="text-xs text-mute">
                  {item}
                </span>
              </div>
            ))}
          </div>
        </Panel>

        {/* Current status */}

        <Panel className="p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">
              Current status
            </h3>

            <span
              className={clsx(
                "h-2 w-2 rounded-full",
                failed
                  ? "bg-danger"
                  : completed
                    ? "bg-success"
                    : cancelled
                      ? "bg-mute"
                      : "animate-pulse bg-accent"
              )}
            />
          </div>

          <p
            className="mt-2 text-xs leading-relaxed text-mute"
            aria-live="polite"
          >
            {failed
              ? "The forensic analysis service returned an error."
              : completed
                ? "The examination has completed successfully."
                : cancelled
                  ? "The examination was cancelled."
                  : progressMessage}
          </p>
        </Panel>
      </div>
    </div>
  );
}
