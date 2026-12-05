
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Images,
  Crosshair,
  Activity,
  ScanSearch,
  FileDown,
  HelpCircle,
  Settings2,
  UploadCloud,
  Sparkles,
  ShieldCheck,
  Layers3,
  Clock3,
  ScanLine,
  CircleCheck,
  AlertTriangle,
  FolderOpen,
} from "lucide-react";

import { useApp } from "../context/AppContext.jsx";
import { CATEGORIES } from "../data/mockAnalyses.js";
import { Badge } from "../components/common/Badges.jsx";
import { timeAgo } from "../utils/imageUtils.js";
import { getIcon } from "../utils/iconMap.js";
import { Skeleton } from "../components/common/Skeleton.jsx";

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function getFaceDetectionCount(faceDetection) {
  if (!faceDetection) return 0;

  if (Array.isArray(faceDetection.faces)) {
    return faceDetection.faces.length;
  }

  const count = Number(faceDetection.count);
  return Number.isFinite(count) && count > 0 ? count : 0;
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

const ACTIVITY_ICON = {
  analysis: ScanSearch,
  context: HelpCircle,
  export: FileDown,
  system: Settings2,
};

/* -------------------------------------------------------------------------- */
/* REUSABLE COMPONENTS                                                        */
/* -------------------------------------------------------------------------- */

function SectionHeading({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          {title}
        </h2>

        {subtitle && (
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, accent = "violet" }) {
  const accents = {
    violet: "border-violet-400/15 bg-violet-400/10 text-violet-300",
    cyan: "border-cyan-400/15 bg-cyan-400/10 text-cyan-300",
    pink: "border-fuchsia-400/15 bg-fuchsia-400/10 text-fuchsia-300",
    green: "border-emerald-400/15 bg-emerald-400/10 text-emerald-300",
  };

  return (
    <div className="group flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#11182a]/75 p-4 shadow-[0_10px_35px_rgba(0,0,0,0.14)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-violet-300/25 hover:bg-[#171d32]">
      <div
        className={clsx(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105",
          accents[accent]
        )}
      >
        <Icon size={21} strokeWidth={1.8} />
      </div>

      <div className="min-w-0">
        <p className="text-xl font-semibold tracking-tight text-white">
          {value}
        </p>
        <p className="truncate text-xs text-slate-400">{label}</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* OVERVIEW                                                                    */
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

  const backendHistory = useMemo(
    () =>
      history.filter(
        (item) => item?.analysisEngine === "backend"
      ),
    [history]
  );

  useEffect(() => {
    if (!settings?.animations) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);

    const timer = setTimeout(() => setLoading(false), 550);

    return () => clearTimeout(timer);
  }, [settings?.animations]);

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

        if (priority === "high") counts.High++;
        else if (priority === "medium") counts.Medium++;
        else if (priority === "low") counts.Low++;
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

  const breakdown = useMemo(() => {
    const map = {};

    backendHistory.forEach((analysis) => {
      const category = analysis.category || "unknown";
      map[category] = (map[category] || 0) + 1;
    });

    return Object.entries(map)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [backendHistory]);

  const maxBreak = Math.max(
    1,
    ...breakdown.map((item) => item.count)
  );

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

  const localizationChecks = backendHistory.filter((item) =>
    hasLocalizationResult(item.localization)
  ).length;

  const flaggedAnalyses = backendHistory.filter(
    (item) =>
      item.localization?.manipulationDetected === true
  ).length;

  const totalFaces = backendHistory.reduce(
    (sum, item) =>
      sum + getFaceDetectionCount(item.faceDetection),
    0
  );

  const heroAnalysis = recent[0];

  const heroImage = heroAnalysis
    ? resolveImage(heroAnalysis)?.src || "/verisight-hero.png"
    : "/verisight-hero.png";

  const isLight = settings?.theme === "light";

  return (
    <>

      <style>{`
        .overview-page.overview-light [class*="bg-[#11182a]"] {
          background: rgba(255, 255, 255, 0.94) !important;
          border-color: rgba(100, 116, 139, 0.20) !important;
          box-shadow: 0 10px 28px rgba(30, 55, 90, 0.075) !important;
          color: #17243b;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-white {
          color: #17243b !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-300 {
          color: #475569 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-400,
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-500 {
          color: #64748b !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] [class*="border-white"] {
          border-color: rgba(100, 116, 139, 0.18) !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] [class*="bg-white/"] {
          background-color: rgba(100, 116, 139, 0.10) !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .group-hover\\:bg-white\\/\\[0\\.025\\]:hover {
          background: rgba(15, 23, 42, 0.035) !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"]:hover {
          border-color: rgba(8, 145, 178, 0.28) !important;
        }
        .overview-page.overview-light .text-slate-600 {
          color: #64748b !important;
        }
        /* Section titles sit outside the light panels, so give them an
           explicit light-theme color instead of the dark-theme white. */
        .overview-page.overview-light h2.text-white {
          color: #17243b !important;
        }
        /* Activity timeline: soften the connector and icon tiles in light mode. */
        .overview-page.overview-light [class*="bg-[#171d32]"] {
          background: #f1edff !important;
          border-color: rgba(139, 92, 246, 0.22) !important;
          color: #7650d8 !important;
        }
        .overview-page.overview-light [class*="bg-white/10"] {
          background: rgba(100, 116, 139, 0.20) !important;
        }
        .overview-page.overview-light .border-white\\/\\[0\\.06\\] {
          border-color: rgba(100, 116, 139, 0.20) !important;
        }


        /* Stronger contrast for the forensic summary panels in Light Mode. */
        .overview-page.overview-light [class*="bg-[#11182a]"] {
          background: #ffffff !important;
          border-color: #cbd5e1 !important;
          box-shadow: 0 14px 34px rgba(30, 55, 90, 0.10), 0 2px 6px rgba(30, 55, 90, 0.035) !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] h3.text-white,
        .overview-page.overview-light [class*="bg-[#11182a]"] p.text-white {
          color: #17243b !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-300 {
          color: #475569 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-400,
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-slate-500 {
          color: #52627d !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-rose-300 {
          color: #e11d48 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-amber-300 {
          color: #b45309 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] .text-cyan-300 {
          color: #0e7490 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] [class*="bg-white/"] {
          background-color: #e2e8f0 !important;
        }
        .overview-page.overview-light [class*="bg-[#11182a]"] [class*="border-white"] {
          border-color: #d5deea !important;
        }

        /* Light-mode hero: preserve its 3D artwork while brightening the banner. */
        .overview-page.overview-light > section:first-of-type {
          background: linear-gradient(125deg, #ffffff 0%, #f2f8ff 52%, #f4f0ff 100%) !important;
          border-color: rgba(100, 116, 139, 0.22) !important;
          box-shadow: 0 20px 55px rgba(54, 78, 120, 0.13) !important;
        }
        .overview-page.overview-light > section:first-of-type > div:first-child {
          background: radial-gradient(ellipse at 78% 12%, rgba(139,92,246,0.13), transparent 43%),
                      radial-gradient(ellipse at 5% 90%, rgba(34,211,238,0.15), transparent 42%) !important;
        }
        .overview-page.overview-light > section:first-of-type h1 {
          color: #14213a !important;
        }

        /* Richer violet-to-cyan treatment for the highlighted Evidence text. */
        .overview-page.overview-light > section:first-of-type h1 span {
          background-image: linear-gradient(90deg, #8b5cf6 0%, #7c3aed 48%, #0891b2 100%) !important;
          background-clip: text !important;
          -webkit-background-clip: text !important;
          -webkit-text-fill-color: transparent !important;
          color: transparent !important;
          opacity: 1 !important;
        }

        /* Remove the opacity washout from the hero description in Light Mode. */
        .overview-page.overview-light > section:first-of-type p.mt-5 {
          color: #475569 !important;
          opacity: 1 !important;
          -webkit-text-fill-color: #475569 !important;
        }

        .overview-page.overview-light > section:first-of-type .text-slate-200 { color: #33445f !important; }
        .overview-page.overview-light > section:first-of-type .text-slate-300 { color: #475569 !important; }
        .overview-page.overview-light > section:first-of-type .text-slate-400,
        .overview-page.overview-light > section:first-of-type .text-slate-500 { color: #52627d !important; }
        .overview-page.overview-light > section:first-of-type .text-slate-700 { color: #94a3b8 !important; }
        .overview-page.overview-light > section:first-of-type button:nth-of-type(2) {
          background: rgba(255,255,255,0.82) !important;
          border-color: rgba(100,116,139,0.25) !important;
          color: #263852 !important;
          box-shadow: 0 5px 16px rgba(40,60,90,0.06);
        }
        .overview-page.overview-light > section:first-of-type button:nth-of-type(2):hover {
          background: #ffffff !important;
          border-color: rgba(139,92,246,0.38) !important;
        }
        .overview-page.overview-light > section:first-of-type .absolute.-right-\\[1\\%\\].top-\\[30\\%\\] {
          background: rgba(255,255,255,0.95) !important;
          border-color: rgba(139,92,246,0.24) !important;
          box-shadow: 0 18px 42px rgba(45,65,100,0.16), 0 0 24px rgba(139,92,246,0.10) !important;
        }
        .overview-page.overview-light > section:first-of-type .absolute.-right-\\[1\\%\\].top-\\[30\\%\\] .text-slate-200 { color: #33445f !important; }
        .overview-page.overview-light > section:first-of-type .absolute.-right-\\[1\\%\\].top-\\[30\\%\\] .text-slate-400 { color: #718096 !important; }


        /* Color-rich Light Mode: keep the canvas bright, but give each surface
           a distinct cool-toned tint and stronger visual separation. */
        .overview-page.overview-light {
          background:
            radial-gradient(ellipse at 7% 7%, rgba(34, 211, 238, 0.16), transparent 31%),
            radial-gradient(ellipse at 94% 12%, rgba(167, 139, 250, 0.18), transparent 34%),
            radial-gradient(ellipse at 52% 72%, rgba(96, 165, 250, 0.10), transparent 38%);
          border-radius: 28px;
        }

        /* Hero gets a more vivid aqua-to-lavender wash, without reducing text contrast. */
        .overview-page.overview-light > section:first-of-type {
          background:
            radial-gradient(ellipse at 82% 12%, rgba(167, 139, 250, 0.28), transparent 42%),
            radial-gradient(ellipse at 8% 88%, rgba(34, 211, 238, 0.23), transparent 43%),
            linear-gradient(118deg, #f8fdff 0%, #eaf8ff 48%, #f0eaff 100%) !important;
          border-color: #c7d7f4 !important;
          box-shadow: 0 22px 58px rgba(72, 91, 150, 0.16), inset 0 1px 0 rgba(255,255,255,.95) !important;
        }
        .overview-page.overview-light > section:first-of-type > div:first-child {
          background:
            radial-gradient(ellipse at 78% 12%, rgba(139,92,246,0.22), transparent 43%),
            radial-gradient(ellipse at 5% 90%, rgba(34,211,238,0.22), transparent 42%) !important;
        }

        /* Metric tiles: subtle individual color identities rather than plain white. */
        .overview-page.overview-light > section:nth-of-type(2) > div:nth-child(1) {
          background: linear-gradient(135deg, #ffffff 0%, #f3edff 100%) !important;
          border-color: #d9c9ff !important;
        }
        .overview-page.overview-light > section:nth-of-type(2) > div:nth-child(2) {
          background: linear-gradient(135deg, #ffffff 0%, #e8faff 100%) !important;
          border-color: #b8eaf6 !important;
        }
        .overview-page.overview-light > section:nth-of-type(2) > div:nth-child(3) {
          background: linear-gradient(135deg, #ffffff 0%, #fff0fb 100%) !important;
          border-color: #f2c9eb !important;
        }
        .overview-page.overview-light > section:nth-of-type(2) > div:nth-child(4) {
          background: linear-gradient(135deg, #ffffff 0%, #e8fbf5 100%) !important;
          border-color: #b9eadb !important;
        }
        .overview-page.overview-light > section:nth-of-type(2) > div {
          box-shadow: 0 12px 28px rgba(55, 75, 125, 0.09), inset 0 1px 0 #fff !important;
        }

        /* Recent-analysis cards and empty state. */
        .overview-page.overview-light section button[class*="bg-[#11182a]"],
        .overview-page.overview-light section > div[class*="bg-[#11182a]"] {
          background: linear-gradient(145deg, #ffffff 0%, #f4f7ff 100%) !important;
          border-color: #d2dced !important;
          box-shadow: 0 12px 30px rgba(55, 75, 125, 0.09) !important;
        }
        .overview-page.overview-light section button[class*="bg-[#11182a]"]:hover {
          background: linear-gradient(145deg, #ffffff 0%, #f0edff 100%) !important;
          border-color: #b9a5ff !important;
        }

        /* Forensic summary panels: add a gentle cyan/violet wash and stronger edges. */
        .overview-page.overview-light > section:nth-of-type(4) > div:first-child {
          background: linear-gradient(145deg, #ffffff 0%, #effaff 100%) !important;
          border-color: #b8e6f3 !important;
          box-shadow: 0 14px 34px rgba(34, 113, 145, 0.10) !important;
        }
        .overview-page.overview-light > section:nth-of-type(4) > div:last-child {
          background: linear-gradient(145deg, #ffffff 0%, #f5f0ff 100%) !important;
          border-color: #d9caff !important;
          box-shadow: 0 14px 34px rgba(104, 78, 165, 0.10) !important;
        }

        /* Make the activity list feel less grey and more like a polished workspace. */
        .overview-page.overview-light section ol > li {
          background: linear-gradient(90deg, #f0f6ff 0%, #f7f3ff 100%);
          border: 1px solid #e0e7f4;
          margin-bottom: 5px;
        }
        .overview-page.overview-light section ol > li:hover {
          background: linear-gradient(90deg, #e8f8ff 0%, #f0eaff 100%) !important;
          border-color: #c9d5f5;
        }
        .overview-page.overview-light .border-t.border-white\\/\\[0\\.06\\] {
          border-color: #d8e1ef !important;
        }
        .overview-page.overview-light .border-t.border-white\\/\\[0\\.08\\] {
          border-color: #d5e0ee !important;
        }

        /* Bring supporting copy up from muted grey while preserving hierarchy. */
        .overview-page.overview-light .text-slate-500,
        .overview-page.overview-light .text-slate-600 {
          color: #536783 !important;
        }
        .overview-page.overview-light .text-slate-400 {
          color: #60738f !important;
        }
        .overview-page.overview-light h2,
        .overview-page.overview-light h3 {
          color: #1c2b46;
        }
      `}</style>
      <div className={clsx("overview-page relative space-y-7 pb-8", isLight && "overview-light")}>

      {/* HERO SECTION */}
      <section className="relative isolate overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#0c1222] shadow-[0_20px_65px_rgba(0,0,0,0.28)]">

        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_15%,rgba(124,58,237,0.22),transparent_42%),radial-gradient(ellipse_at_5%_90%,rgba(34,211,238,0.12),transparent_40%)]" />

        <div className="pointer-events-none absolute -right-20 top-0 h-72 w-72 rounded-full bg-violet-600/15 blur-[100px]" />

        <div className="relative grid items-center gap-8 px-6 py-9 sm:px-9 sm:py-11 lg:grid-cols-[1.05fr_0.95fr] lg:px-11">

          {/* HERO TEXT */}
          <div className="relative z-10">

            <div className="mb-5 flex items-center gap-2">
              <span className="h-px w-7 bg-cyan-300" />

              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-700 sm:text-xs">
                AI-powered image forensics
              </span>
            </div>

            <h1 className="max-w-xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.7rem]">
              Investigate
              <br />
              Visual{" "}
              <span className="bg-gradient-to-r from-violet-300 via-purple-400 to-cyan-300 bg-clip-text text-transparent">
                Evidence.
              </span>
            </h1>

            <p className="mt-5 max-w-lg text-sm leading-7 text-slate-300/80 sm:text-base">
              Detect manipulation, verify authenticity and uncover
              the story behind visual evidence with AI-powered forensics.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">

              <button
                type="button"
                onClick={() => navigate("new")}
                className="group inline-flex items-center gap-3 rounded-xl border border-violet-300/30 bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-[0_8px_30px_rgba(124,58,237,0.25)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_35px_rgba(124,58,237,0.4)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300"
              >
                <UploadCloud size={18} />
                Start New Analysis

                <ArrowRight
                  size={17}
                  className="transition-transform group-hover:translate-x-1"
                />
              </button>

              <button
                type="button"
                onClick={() => navigate("history")}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-medium text-slate-200 transition-all duration-300 hover:border-violet-300/40 hover:bg-white/[0.08]"
              >
                <FolderOpen size={17} />
                Explore Workspace
              </button>

            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <CircleCheck size={13} className="text-emerald-400" />
                Image authenticity
              </span>

              <span className="text-slate-700">•</span>
              <span>Manipulation detection</span>

              <span className="text-slate-700">•</span>
              <span>Forensic localization</span>
            </div>

          </div>

          {/* PREMIUM 3D GLASS EVIDENCE COMPOSITION */}
          <div
            className="relative mx-auto w-full max-w-[530px] py-12 sm:py-14"
            style={{
              perspective: "1600px",
              perspectiveOrigin: "50% 45%",
            }}
          >

            {/* Atmospheric lighting */}
            <div className="pointer-events-none absolute left-[15%] top-[5%] h-64 w-64 rounded-full bg-violet-500/30 blur-[100px]" />

            <div className="pointer-events-none absolute bottom-0 right-[10%] h-52 w-52 rounded-full bg-cyan-400/20 blur-[100px]" />

            {/* Entire 3D scene */}
            <div
              className="relative w-full"
              style={{
                transformStyle: "preserve-3d",
                transform: "rotateY(-5deg)",
              }}
            >

              {/* Rear glass sheet */}
              <div
                className="absolute left-[15%] top-0 h-[275px] w-[79%] overflow-hidden rounded-[19px] border border-cyan-300/40 shadow-[0_15px_45px_rgba(34,211,238,0.13)]"
                style={{
                  transform: "translate3d(0,0,-90px) rotateY(-12deg) rotateZ(7deg)",
                  transformStyle: "preserve-3d",
                  background:
                    "linear-gradient(135deg,rgba(34,211,238,0.20),rgba(30,64,175,0.08) 55%,rgba(139,92,246,0.15))",
                  backdropFilter: "blur(9px)",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-cyan-300/10" />
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/80 to-transparent" />
              </div>

              {/* Middle glass sheet */}
              <div
                className="absolute left-[9%] top-[5%] h-[275px] w-[82%] overflow-hidden rounded-[19px] border border-violet-300/40 shadow-[0_15px_50px_rgba(139,92,246,0.18)]"
                style={{
                  transform: "translate3d(0,0,-45px) rotateY(8deg) rotateZ(-5deg)",
                  transformStyle: "preserve-3d",
                  background:
                    "linear-gradient(135deg,rgba(139,92,246,0.20),rgba(30,41,90,0.12),rgba(34,211,238,0.08))",
                  backdropFilter: "blur(7px)",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-violet-400/10" />
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-200/70 to-transparent" />
              </div>

              {/* Main foreground evidence card */}
              <div
                className="group relative z-10 ml-[4%] w-[89%] overflow-hidden rounded-[19px] border border-violet-200/60 bg-[#11172b] p-[2px] shadow-[0_35px_75px_rgba(0,0,0,0.55),0_0_35px_rgba(139,92,246,0.22),0_0_70px_rgba(34,211,238,0.08)] transition-transform duration-700 ease-out hover:-translate-y-[5px]"
                style={{
                  transform: "translate3d(0,0,35px) rotateY(-9deg) rotateX(3deg) rotateZ(1.5deg)",
                  transformStyle: "preserve-3d",
                }}
              >

                <div className="relative aspect-[1.55/1] overflow-hidden rounded-[16px] bg-[#11172b]">

                  <img
                    src={heroImage}
                    alt="Visual evidence preview"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />

                  {/* Cinematic glass tint */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-300/[0.13] via-transparent to-cyan-300/[0.10]" />

                  {/* Surface reflection */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-50"
                    style={{
                      background:
                        "linear-gradient(115deg,rgba(255,255,255,0.20) 0%,transparent 23%,transparent 72%,rgba(167,139,250,0.12) 100%)",
                    }}
                  />

                  {/* Subtle forensic grid */}
                  <div
                    className="pointer-events-none absolute inset-y-0 right-0 w-[43%] opacity-25"
                    style={{
                      backgroundImage:
                        "linear-gradient(rgba(148,163,184,0.2) 1px, transparent 1px),linear-gradient(90deg,rgba(148,163,184,0.2) 1px,transparent 1px)",
                      backgroundSize: "25px 25px",
                    }}
                  />

                  {/* Detection brackets */}
                  <div className="pointer-events-none absolute inset-5">
                    <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-cyan-300" />
                    <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-cyan-300" />
                    <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-cyan-300" />
                    <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-cyan-300" />
                  </div>

                  {/* Refined image label */}
                  <div className="absolute bottom-0 left-0 right-0 px-7 pb-7 pt-14">
                    <div className="absolute inset-0 bg-gradient-to-t from-[#07101f]/75 via-[#07101f]/20 to-transparent" />

                    <div className="relative flex items-end justify-between gap-4">
                      <div className="min-w-0 space-y-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-cyan-300">
                          Visual Evidence
                        </p>

                        <p className="truncate text-xs font-medium text-white/95">
                          {heroAnalysis?.fileName || "Evidence preview"}
                        </p>
                      </div>

                      <div className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-300/20 bg-slate-950/35 text-cyan-300 backdrop-blur-md">
                        <ScanLine size={16} />
                      </div>
                    </div>
                  </div>

                  {/* Inner glass edge */}
                  <div className="pointer-events-none absolute inset-0 rounded-[16px] border border-white/15" />

                </div>
              </div>

              {/* Floating analysis panel */}
              <div
                className="absolute -right-[1%] top-[30%] z-30 w-[150px] rounded-xl border border-violet-200/55 bg-[#17172e]/90 p-3.5 shadow-[0_22px_55px_rgba(0,0,0,0.55),0_0_28px_rgba(139,92,246,0.22)] backdrop-blur-2xl sm:w-[165px]"
                style={{
                  transform: "translate3d(0,0,95px)",
                  animation: "verisightFloat3D 5s ease-in-out infinite",
                }}
              >

                <p className="mb-3 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Analysis modules
                </p>

                <div className="space-y-3 text-[10px] text-slate-200 sm:text-[11px]">

                  <div className="flex items-center justify-between gap-2">
                    <span>AI Analysis</span>
                    <CircleCheck size={13} className="shrink-0 text-emerald-400" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span>Manipulation Check</span>
                    <CircleCheck size={13} className="shrink-0 text-emerald-400" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span>Artifact Detection</span>
                    <span className="h-3 w-3 shrink-0 rounded-full border-2 border-slate-500" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span>Context Verification</span>
                    <span className="h-3 w-3 shrink-0 rounded-full border-2 border-slate-500" />
                  </div>

                </div>
              </div>

            </div>

            {/* Reflection beneath composition */}
            <div className="pointer-events-none absolute bottom-4 left-[15%] h-7 w-[70%] rounded-full bg-violet-500/30 blur-2xl" />

          </div>
        </div>
      </section>

      {/* BACKEND METRICS */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

        <MetricCard
          icon={Images}
          label="Images examined"
          value={backendHistory.length}
          accent="violet"
        />

        <MetricCard
          icon={ShieldCheck}
          label="Localization checks"
          value={localizationChecks}
          accent="cyan"
        />

        <MetricCard
          icon={AlertTriangle}
          label="Analyses with flagged regions"
          value={flaggedAnalyses}
          accent="pink"
        />

        <MetricCard
          icon={ScanLine}
          label="Faces detected"
          value={totalFaces}
          accent="green"
        />

      </section>

      {/* RECENT INVESTIGATIONS */}
      <section>

        <SectionHeading
          title="Recent investigations"
          subtitle="Your latest backend image examinations"
          action={
            <button
              type="button"
              onClick={() => navigate("history")}
              className="inline-flex items-center gap-2 text-xs font-semibold text-violet-300 transition-colors hover:text-cyan-300 sm:text-sm"
            >
              View all
              <ArrowRight size={15} />
            </button>
          }
        />

        {recent.length > 0 ? (

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            {recent.map((analysis, index) => {
              const { src } = resolveImage(analysis) || {};

              const category = CATEGORIES[analysis.category];
              const Icon = getIcon(category?.icon);

              const findingCount = Array.isArray(analysis.findings)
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
                <button
                  key={analysis.id}
                  type="button"
                  onClick={() => openAnalysis(analysis.id)}
                  style={{ animationDelay: `${index * 70}ms` }}
                  className="group min-w-0 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#11182a]/80 text-left shadow-[0_12px_35px_rgba(0,0,0,0.2)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1.5 hover:border-violet-300/35 hover:shadow-[0_18px_40px_rgba(91,60,180,0.14)]"
                >

                  <div className="relative aspect-[1.55/1] overflow-hidden bg-[#172136]">

                    {loading ? (
                      <Skeleton className="h-full w-full" />
                    ) : src ? (
                      <img
                        src={src}
                        alt={analysis.fileName || "Investigation image"}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-500">
                        <Images size={30} />
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-[#080d19]/70 via-transparent to-transparent opacity-70" />

                    <div className="absolute right-3 top-3 rounded-lg border border-white/15 bg-black/35 p-2 text-white backdrop-blur-md transition-colors group-hover:bg-violet-600/70">
                      <ArrowRight size={15} />
                    </div>

                  </div>

                  <div className="p-4">

                    <p className="truncate text-sm font-semibold text-white">
                      {analysis.fileName || "Untitled image"}
                    </p>

                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      {Icon && <Icon size={12} />}
                      {category?.label || "Unknown category"}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">

                      {localizationAvailable ? (
                        <Badge tone={flagged ? "danger" : "accent"}>
                          {flagged ? "Regions flagged" : "No regions flagged"}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">
                          Localization unavailable
                        </Badge>
                      )}

                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[10px] text-slate-500">

                      <span>
                        {findingCount} regions
                        {faceCount > 0 && ` · ${faceCount} faces`}
                      </span>

                      <span className="flex items-center gap-1">
                        <Clock3 size={11} />
                        {timeAgo(analysis.createdAt)}
                      </span>

                    </div>

                  </div>
                </button>
              );
            })}

          </div>

        ) : (

          <div className="rounded-2xl border border-white/[0.09] bg-[#11182a]/70 px-5 py-12 text-center backdrop-blur-xl">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-400/10 text-violet-300">
              <Images size={25} />
            </div>

            <h3 className="mt-4 text-base font-semibold text-white">
              No investigations yet
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Your completed image examinations will appear here.
            </p>

            <button
              type="button"
              onClick={() => navigate("new")}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600/90 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Start your first investigation
              <ArrowRight size={15} />
            </button>

          </div>
        )}

      </section>

      {/* FORENSIC OVERVIEW */}
      <section className="grid gap-5 xl:grid-cols-2">

        {/* Localization priority */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#11182a]/75 p-5 shadow-[0_15px_40px_rgba(0,0,0,0.16)] backdrop-blur-xl sm:p-6">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/15 bg-cyan-400/10 text-cyan-300">
              <Crosshair size={19} />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">
                Localization priority
              </h3>

              <p className="mt-0.5 text-xs text-slate-500">
                CoCoGlide flagged regions by priority
              </p>
            </div>

          </div>

          <div className="mt-7 space-y-6">

            {Object.entries(priorityDistribution).map(
              ([priority, count]) => {

                const percentage =
                  totalPriorities > 0
                    ? (count / totalPriorities) * 100
                    : 0;

                const styles = {
                  High: {
                    bar: "from-rose-500 to-red-400",
                    text: "text-rose-300",
                  },
                  Medium: {
                    bar: "from-amber-400 to-orange-300",
                    text: "text-amber-300",
                  },
                  Low: {
                    bar: "from-cyan-400 to-blue-400",
                    text: "text-cyan-300",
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

                      <span className="font-mono text-xs text-slate-400">
                        {count} regions
                      </span>

                    </div>

                    <div
                      className="h-2 overflow-hidden rounded-full bg-white/[0.06]"
                      role="progressbar"
                      aria-label={`${priority} priority regions`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Number(percentage.toFixed(1))}
                    >
                      <div
                        className={clsx(
                          "h-full rounded-full bg-gradient-to-r transition-all duration-700",
                          styles[priority].bar
                        )}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>

                  </div>
                );
              }
            )}

            {totalPriorities === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                No localization priority data available yet.
              </p>
            )}

            <p className="border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-slate-500">
              Priority represents CoCoGlide's regional localization
              score category. It does not independently confirm
              image manipulation. Face detections are counted separately.
            </p>

          </div>
        </div>

        {/* Category distribution */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#11182a]/75 p-5 shadow-[0_15px_40px_rgba(0,0,0,0.16)] backdrop-blur-xl sm:p-6">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-violet-300">
              <Layers3 size={19} />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">
                Image category distribution
              </h3>

              <p className="mt-0.5 text-xs text-slate-500">
                Backend examinations grouped by image type
              </p>
            </div>

          </div>

          <div className="mt-6 space-y-5">

            {breakdown.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                No image category data available yet.
              </p>
            )}

            {breakdown.map((item) => {

              const category = CATEGORIES[item.category];
              const Icon = getIcon(category?.icon);

              return (
                <div
                  key={item.category}
                  className="flex items-center gap-3"
                >

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
                    {Icon ? <Icon size={17} /> : <Images size={17} />}
                  </div>

                  <div className="min-w-0 flex-1">

                    <div className="mb-2 flex items-center justify-between gap-3">

                      <span className="truncate text-sm text-slate-300">
                        {category?.label || "Unknown"}
                      </span>

                      <span className="font-mono text-xs text-slate-400">
                        {item.count}
                      </span>

                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-700"
                        style={{
                          width: `${(item.count / maxBreak) * 100}%`,
                        }}
                      />
                    </div>

                  </div>
                </div>
              );
            })}

          </div>
        </div>

      </section>

      {/* RECENT ACTIVITY */}
      <section>

        <SectionHeading
          title="Recent activity"
          subtitle="Latest events in your workspace"
        />

        <div className="rounded-2xl border border-white/[0.09] bg-[#11182a]/75 p-4 shadow-[0_15px_40px_rgba(0,0,0,0.16)] backdrop-blur-xl sm:p-5">

          {activity.length > 0 ? (

            <ol className="relative space-y-1">

              <span
                className="absolute bottom-5 left-4 top-5 w-px bg-white/10"
                aria-hidden="true"
              />

              {activity.slice(0, 7).map((item) => {

                const Icon = ACTIVITY_ICON[item.type] || Activity;

                return (
                  <li
                    key={item.id}
                    className="group relative flex gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-white/[0.025]"
                  >

                    <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-[#171d32] text-violet-300 transition-colors group-hover:border-violet-300/35 group-hover:bg-violet-400/10">
                      <Icon size={16} />
                    </span>

                    <div className="min-w-0 flex-1 pt-1">

                      <p className="text-sm leading-snug text-slate-300">
                        {item.text}
                      </p>

                      <p className="mt-1 font-mono text-[10px] text-slate-500">
                        {timeAgo(item.at)}
                      </p>

                    </div>
                  </li>
                );
              })}

            </ol>

          ) : (

            <p className="py-8 text-center text-sm text-slate-500">
              No recent activity to display.
            </p>

          )}

        </div>
      </section>

      {/* FOOTER */}
      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-white/[0.06] pt-5 text-[10px] text-slate-600">
        <Sparkles size={12} className="text-violet-400" />
        <span>VeriSight AI Image Forensics</span>
        <span>·</span>
        <span>Visual evidence. Deeper insights.</span>
      </div>

      </div>
    </>
  );
}
