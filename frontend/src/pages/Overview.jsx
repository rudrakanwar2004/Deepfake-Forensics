
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  Plus,
  ArrowRight,
  Images,
  ShieldAlert,
  HelpCircle,
  Crosshair,
  Activity,
  ScanSearch,
  FileDown,
  Info,
  Settings2,
  ChevronRight,
} from "lucide-react";

import { useApp } from "../context/AppContext.jsx";
import { CATEGORIES } from "../data/mockAnalyses.js";
import { average, TONE_CLASSES } from "../utils/scoreUtils.js";
import { Badge } from "../components/common/Badges.jsx";
import { timeAgo } from "../utils/imageUtils.js";
import { getIcon } from "../utils/iconMap.js";
import { Panel, PanelHeader } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";


/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function getFaceDetectionCount(faceDetection) {
  if (!faceDetection) return 0;

  // Prefer the actual returned face records when available.
  if (Array.isArray(faceDetection.faces)) {
    return faceDetection.faces.length;
  }

  const count = Number(faceDetection.count);

  return Number.isFinite(count) && count > 0
    ? count
    : 0;
}


function hasLocalizationResult(localization) {
  return (
    localization &&
    typeof localization.manipulationDetected === "boolean"
  );
}


function getAnalysisTimestamp(value) {
  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}


/* -------------------------------------------------------------------------- */
/* Summary card                                                               */
/* -------------------------------------------------------------------------- */

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "accent",
  onClick,
  loading,
}) {
  const t = TONE_CLASSES[tone] || TONE_CLASSES.accent;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={clsx(
        "panel group relative overflow-hidden p-4 text-left transition-all sm:p-5",
        onClick && "focus-ring hover:-translate-y-0.5 hover:border-line-strong",
        !onClick && "cursor-default",
        !onClick && "disabled:opacity-100"
      )}
      aria-label={`${label}: ${loading ? "Loading" : value}`}
    >
      <div
        className={clsx(
          "pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-20 blur-2xl transition-opacity",
          onClick && "group-hover:opacity-40",
          t.solid
        )}
        aria-hidden="true"
      />

      <div className="relative flex items-start justify-between">
        <span
          className={clsx(
            "flex h-10 w-10 items-center justify-center rounded-xl",
            t.bg,
            t.text
          )}
        >
          <Icon size={19} aria-hidden="true" />
        </span>

        {onClick && (
          <ChevronRight
            size={16}
            className="text-mute transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
            aria-hidden="true"
          />
        )}
      </div>

      {loading ? (
        <>
          <Skeleton className="mt-4 h-8 w-20" />
          <Skeleton className="mt-2 h-3 w-32" />
        </>
      ) : (
        <>
          <p className="relative mt-4 font-mono text-3xl font-semibold tabular-nums tracking-tight">
            {value}
          </p>

          <p className="relative mt-1 text-sm text-ink">
            {label}
          </p>

          <p className="relative mt-0.5 text-xs text-mute">
            {sub}
          </p>
        </>
      )}
    </button>
  );
}


/* -------------------------------------------------------------------------- */
/* Activity icons                                                             */
/* -------------------------------------------------------------------------- */

const ACTIVITY_ICON = {
  analysis: ScanSearch,
  context: HelpCircle,
  export: FileDown,
  system: Settings2,
};


/* -------------------------------------------------------------------------- */
/* Overview                                                                   */
/* -------------------------------------------------------------------------- */

export default function Overview() {
  const {
    history = [],
    activity = [],
    navigate,
    openAnalysis,
    resolveImage,
    settings,
  } = useApp();

  const [loading, setLoading] = useState(
    Boolean(settings?.animations)
  );


  /* ------------------------------------------------------------------------ */
  /* Backend analyses only                                                    */
  /* ------------------------------------------------------------------------ */

  const backendHistory = useMemo(
    () =>
      history.filter(
        (item) => item?.analysisEngine === "backend"
      ),
    [history]
  );


  /* ------------------------------------------------------------------------ */
  /* Dashboard loading animation                                              */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    if (!settings?.animations) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);

    const timer = setTimeout(() => {
      setLoading(false);
    }, 550);

    return () => clearTimeout(timer);
  }, [settings?.animations]);


  /* ------------------------------------------------------------------------ */
  /* Dashboard statistics                                                     */
  /* ------------------------------------------------------------------------ */

  const stats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;

    const flaggedImages = backendHistory.filter(
      (analysis) =>
        analysis.localization?.manipulationDetected === true
    ).length;

    const totalFindings = backendHistory.reduce(
      (total, analysis) =>
        total + (
          Array.isArray(analysis.findings)
            ? analysis.findings.length
            : 0
        ),
      0
    );

    const flaggedAreas = backendHistory
      .map(
        (analysis) =>
          analysis.localization?.flaggedAreaPercentage
      )
      .filter(
        (value) =>
          typeof value === "number" &&
          Number.isFinite(value)
      );

    const avgFlaggedArea = flaggedAreas.length
      ? Number(average(flaggedAreas).toFixed(2))
      : null;

    // AWS Rekognition face detections are counted separately.
    // They are not manipulation findings.
    const totalFaceDetections = backendHistory.reduce(
      (total, analysis) =>
        total + getFaceDetectionCount(analysis.faceDetection),
      0
    );

    const recent = backendHistory.filter((analysis) => {
      const timestamp = getAnalysisTimestamp(
        analysis.createdAt
      );

      return timestamp > weekAgo;
    }).length;

    return {
      total: backendHistory.length,
      recent,
      flaggedImages,
      avgFlaggedArea,
      totalFindings,
      totalFaceDetections,
    };
  }, [backendHistory]);


  /* ------------------------------------------------------------------------ */
  /* Localization priority distribution                                       */
  /* ------------------------------------------------------------------------ */

  const priorityDistribution = useMemo(() => {
    const counts = {
      High: 0,
      Medium: 0,
      Low: 0,
    };

    backendHistory.forEach((analysis) => {
      const findings = Array.isArray(analysis.findings)
        ? analysis.findings
        : [];

      findings.forEach((finding) => {
        const priority = String(
          finding?.severity || ""
        ).toLowerCase();

        if (priority === "high") {
          counts.High++;
        } else if (priority === "medium") {
          counts.Medium++;
        } else if (priority === "low") {
          counts.Low++;
        }
      });
    });

    return counts;
  }, [backendHistory]);


  const totalPriorities = useMemo(
    () =>
      Object.values(priorityDistribution).reduce(
        (sum, value) => sum + value,
        0
      ),
    [priorityDistribution]
  );


  /* ------------------------------------------------------------------------ */
  /* Image category distribution                                              */
  /* ------------------------------------------------------------------------ */

  const breakdown = useMemo(() => {
    const map = {};

    backendHistory.forEach((analysis) => {
      const category = analysis.category || "unknown";

      map[category] = (map[category] || 0) + 1;
    });

    return Object.entries(map)
      .map(([category, count]) => ({
        category,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [backendHistory]);


  const maxBreak = Math.max(
    1,
    ...breakdown.map((item) => item.count)
  );


  /* ------------------------------------------------------------------------ */
  /* Most recent backend analyses                                             */
  /* ------------------------------------------------------------------------ */

  const recent = useMemo(
    () =>
      [...backendHistory]
        .sort(
          (a, b) =>
            getAnalysisTimestamp(b.createdAt) -
            getAnalysisTimestamp(a.createdAt)
        )
        .slice(0, 4),
    [backendHistory]
  );


  /* ------------------------------------------------------------------------ */
  /* Empty dashboard state                                                    */
  /* ------------------------------------------------------------------------ */

  if (backendHistory.length === 0) {
    return (
      <Panel className="mx-auto mt-10 max-w-2xl">
        <EmptyState
          icon={Images}
          title="No analyses yet"
          message="Your analysis history is empty. Upload an image to begin your first forensic examination."
          action={
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => navigate("new")}
            >
              Start New Analysis
            </Button>
          }
        />
      </Panel>
    );
  }


  /* ------------------------------------------------------------------------ */
  /* Dashboard                                                                */
  /* ------------------------------------------------------------------------ */

  return (
    <div className="space-y-6">

      {/* Welcome section */}
      <section className="panel fade-up relative overflow-hidden p-6 sm:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(500px 220px at 90% 0%, var(--glow), transparent 70%)",
          }}
        />

        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 md:block"
          aria-hidden="true"
        >
          <div
            className="scan-line"
            style={{ animationDuration: "5s" }}
          />
        </div>

        <div className="relative max-w-2xl">
          <p className="hud-label mb-3 text-accent">
            Visual forensics workspace
          </p>

          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Welcome to{" "}
            <span className="bg-gradient-to-r from-accent to-violet bg-clip-text text-transparent">
              VeriSight
            </span>
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-mute sm:text-base">
            Inspect images for signs of AI generation and manipulation
            using trained forensic models, image localization,
            facial-region analysis, and AI-assisted explanations.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              variant="primary"
              size="lg"
              icon={Plus}
              onClick={() => navigate("new")}
            >
              Start New Analysis
            </Button>

            <Button
              variant="secondary"
              size="lg"
              iconRight={ArrowRight}
              onClick={() => navigate("history")}
            >
              Browse history
            </Button>
          </div>
        </div>
      </section>


      {/* Summary cards */}
      <section
        aria-label="Summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        <StatCard
          loading={loading}
          icon={Images}
          label="Total analyses"
          value={stats.total}
          sub={`${stats.recent} in the last 7 days`}
          onClick={() => navigate("history")}
        />

        <StatCard
          loading={loading}
          icon={ShieldAlert}
          tone="danger"
          label="Images flagged"
          value={stats.flaggedImages}
          sub="Flagged by CoCoGlide localization"
          onClick={() => navigate("findings")}
        />

        <StatCard
          loading={loading}
          icon={Crosshair}
          tone="warn"
          label="Average flagged area"
          value={
            stats.avgFlaggedArea === null
              ? "N/A"
              : `${stats.avgFlaggedArea}%`
          }
          sub="Across analyses with localization results"
        />

        <StatCard
          loading={loading}
          icon={Activity}
          tone="accent"
          label="Localization findings"
          value={stats.totalFindings}
          sub="Recorded CoCoGlide regions"
          onClick={() => navigate("findings")}
        />

        <StatCard
          loading={loading}
          icon={ScanSearch}
          tone="accent"
          label="Faces detected"
          value={stats.totalFaceDetections}
          sub="AWS Rekognition detections"
        />
      </section>


      {/* Recent analyses and localization priorities */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">

        {/* Recent analyses */}
        <Panel>
          <PanelHeader
            icon={Images}
            title="Recent analyses"
            subtitle="Click one to reopen its report"
            actions={
              <Button
                size="xs"
                variant="ghost"
                iconRight={ArrowRight}
                onClick={() => navigate("history")}
              >
                View all
              </Button>
            }
          />

          <ul className="grid gap-3 p-4 sm:grid-cols-2">
            {recent.map((analysis) => {
              const { src } = resolveImage(analysis) || {};

              const category = CATEGORIES[analysis.category];
              const Icon = getIcon(category?.icon);

              const findingCount = Array.isArray(
                analysis.findings
              )
                ? analysis.findings.length
                : 0;

              const localizationAvailable =
                hasLocalizationResult(analysis.localization);

              const flagged =
                analysis.localization?.manipulationDetected === true;

              const faceCount = getFaceDetectionCount(
                analysis.faceDetection
              );

              return (
                <li key={analysis.id}>
                  <button
                    type="button"
                    onClick={() => openAnalysis(analysis.id)}
                    className="panel-inset focus-ring group flex w-full gap-3 p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong"
                  >
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-surface-3">
                      {loading ? (
                        <Skeleton className="h-full w-full" />
                      ) : src ? (
                        <img
                          src={src}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-mute">
                          <Images size={22} aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 py-0.5">
                      <p className="truncate text-sm font-semibold">
                        {analysis.fileName || "Untitled image"}
                      </p>

                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-mute">
                        {Icon && (
                          <Icon size={12} aria-hidden="true" />
                        )}
                        {category?.label || "Unknown category"}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {localizationAvailable ? (
                          <Badge tone={flagged ? "danger" : "accent"}>
                            {flagged
                              ? "Regions flagged"
                              : "No regions flagged"}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">
                            Localization unavailable
                          </Badge>
                        )}

                        <span className="font-mono text-[11px] text-mute">
                          {findingCount} region
                          {findingCount === 1 ? "" : "s"}
                        </span>
                      </div>

                      {faceCount > 0 && (
                        <p className="mt-1 text-[10px] text-mute">
                          {faceCount} face
                          {faceCount === 1 ? "" : "s"} detected
                        </p>
                      )}

                      <p className="mt-2 text-[10px] text-mute">
                        {timeAgo(analysis.createdAt)}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}

            {recent.length === 0 && (
              <li className="col-span-full p-6 text-center text-sm text-mute">
                No backend analyses available yet.
              </li>
            )}
          </ul>
        </Panel>


        {/* Localization priority distribution */}
        <Panel>
          <PanelHeader
            icon={Crosshair}
            title="Localization priority distribution"
            subtitle="CoCoGlide flagged regions by priority"
          />

          <div className="space-y-5 p-4 sm:p-5">
            {Object.entries(priorityDistribution).map(
              ([priority, count]) => {
                const percentage =
                  totalPriorities > 0
                    ? (count / totalPriorities) * 100
                    : 0;

                const styles = {
                  High: {
                    bar: "bg-danger",
                    text: "text-danger",
                  },
                  Medium: {
                    bar: "bg-warn",
                    text: "text-warn",
                  },
                  Low: {
                    bar: "bg-accent",
                    text: "text-accent",
                  },
                };

                return (
                  <div key={priority}>
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={clsx(
                          "text-sm font-medium",
                          styles[priority].text
                        )}
                      >
                        {priority} priority
                      </span>

                      <span className="font-mono text-xs text-mute">
                        {count} regions
                      </span>
                    </div>

                    <div
                      className="h-2 overflow-hidden rounded-full bg-surface-3"
                      role="progressbar"
                      aria-label={`${priority} priority regions`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Number(percentage.toFixed(1))}
                    >
                      <div
                        className={clsx(
                          "h-full rounded-full transition-all duration-700",
                          styles[priority].bar
                        )}
                        style={{
                          width: `${percentage}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              }
            )}

            {totalPriorities === 0 && (
              <p className="py-12 text-center text-sm text-mute">
                No localization priority data available yet.
              </p>
            )}

            <p className="border-t border-line pt-3 text-xs leading-relaxed text-mute">
              Priority represents CoCoGlide's regional localization
              score category. It does not confirm that an image
              has been manipulated. AWS Rekognition face detections
              are reported separately and do not contribute to these
              priority counts.
            </p>
          </div>
        </Panel>
      </div>


      {/* Category breakdown and recent activity */}
      <div className="grid gap-6 lg:grid-cols-2">

        {/* Image category distribution */}
        <Panel>
          <PanelHeader
            icon={Images}
            title="Image category distribution"
            subtitle="Backend analyses grouped by image type"
          />

          <ul className="space-y-1 p-3">
            {breakdown.length === 0 && (
              <li className="p-6 text-center text-sm text-mute">
                No image category data available yet.
              </li>
            )}

            {breakdown.map((item) => {
              const category = CATEGORIES[item.category];
              const Icon = getIcon(category?.icon);

              return (
                <li key={item.category}>
                  <div className="flex items-center gap-3 rounded-lg px-2 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                      {Icon && (
                        <Icon size={15} aria-hidden="true" />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate">
                          {category?.label || "Unknown"}
                        </span>

                        <span className="font-mono text-xs text-mute">
                          {item.count}
                        </span>
                      </span>

                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-accent to-violet transition-all duration-700"
                          style={{
                            width: `${
                              (item.count / maxBreak) * 100
                            }%`,
                          }}
                        />
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>


        {/* Recent activity */}
        <Panel>
          <PanelHeader
            icon={Activity}
            title="Recent activity"
            subtitle="Latest events in this workspace"
          />

          <ol className="relative space-y-0 p-4">
            {activity.length > 0 && (
              <span
                className="absolute bottom-6 left-[2.15rem] top-6 w-px bg-line"
                aria-hidden="true"
              />
            )}

            {activity.slice(0, 7).map((item) => {
              const Icon = ACTIVITY_ICON[item.type] || Info;

              return (
                <li
                  key={item.id}
                  className="relative flex gap-3 py-2.5"
                >
                  <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-accent">
                    <Icon size={14} aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">
                      {item.text}
                    </p>

                    <p className="mt-0.5 font-mono text-[11px] text-mute">
                      {timeAgo(item.at)}
                    </p>
                  </div>
                </li>
              );
            })}

            {activity.length === 0 && (
              <li className="py-10 text-center text-sm text-mute">
                No recent activity to display.
              </li>
            )}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
