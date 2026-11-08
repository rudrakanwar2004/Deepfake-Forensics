import { useEffect, useRef } from "react";
import clsx from "clsx";
import { Check, Loader2, X, RotateCcw, AlertTriangle, Terminal, ShieldAlert } from "lucide-react";
import { STAGES } from "../../data/mockAnalyses.js";
import { CHECKS_PER_STAGE, TOTAL_STEPS, buildLog } from "../../hooks/useAnalysisRunner.js";
import { getIcon } from "../../utils/iconMap.js";
import Button from "../common/Button.jsx";
import { SimTag } from "../common/Badges.jsx";
import { SEV_COLOR } from "./BoundingBox.jsx";

const RESULT_STYLE = {
  ok: "text-accent",
  flag: "text-warn",
  skip: "text-mute",
};
const RESULT_LABEL = { ok: "OK", flag: "FLAGGED", skip: "SKIPPED" };

export default function AnalysisProgress({ analysis, src, aspect = 1.5, runner, onCancel, onRestart, onRetry }) {
  const { step, status, error } = runner;
  const failed = status === "error";
  const stageIdx = Math.min(STAGES.length - 1, Math.floor(step / CHECKS_PER_STAGE));
  const checkIdx = step % CHECKS_PER_STAGE;
  const overall = Math.min(100, Math.round((step / TOTAL_STEPS) * 100));
  const stage = STAGES[stageIdx];
  const log = buildLog(analysis, step);
  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [step]);

  // Candidate regions "appear" while the inspection stages run
  const revealStart = 4;
  const revealEnd = 15;
  const revealed = Math.round(analysis.findings.length * Math.min(1, Math.max(0, (step - revealStart) / (revealEnd - revealStart))));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" aria-live="polite">
      {/* ---------- scanning preview ---------- */}
      <div className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className={clsx("ping-soft absolute inline-flex h-full w-full rounded-full", failed ? "bg-danger" : "bg-accent")} />
              <span className={clsx("relative inline-flex h-2 w-2 rounded-full", failed ? "bg-danger" : "bg-accent")} />
            </span>
            <span className="hud-label !text-ink">{failed ? "Analysis interrupted" : "Inspection in progress"}</span>
          </div>
          <span className="truncate font-mono text-[11px] text-mute">{analysis.fileName}</span>
        </div>

        <div className="relative flex items-center justify-center bg-black p-3 sm:p-5" style={{ backgroundImage: "radial-gradient(circle, #0b1220, #02040a)" }}>
          <div className="relative w-full overflow-hidden rounded-md" style={{ aspectRatio: String(aspect), maxHeight: "60vh", maxWidth: `calc(60vh * ${aspect})` }}>
            {src && <img src={src} alt="" className="h-full w-full object-fill" style={{ filter: "contrast(1.05) saturate(0.7) brightness(0.8)" }} draggable={false} />}
            <div
              className="absolute inset-0"
              aria-hidden="true"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(34,211,238,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.14) 1px, transparent 1px)",
                backgroundSize: "8% 8%",
              }}
            />
            {!failed && (
              <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="scan-line">
                  <div className="scan-trail" />
                </div>
              </div>
            )}
            {analysis.findings.slice(0, revealed).map((f) => (
              <div
                key={f.id}
                aria-hidden="true"
                className="pop-in box-pulse absolute rounded-sm border-2 border-dashed"
                style={{
                  left: `${f.box.x * 100}%`,
                  top: `${f.box.y * 100}%`,
                  width: `${f.box.w * 100}%`,
                  height: `${f.box.h * 100}%`,
                  borderColor: SEV_COLOR[f.severity],
                  background: `color-mix(in srgb, ${SEV_COLOR[f.severity]} 10%, transparent)`,
                }}
              />
            ))}
            {["left-2 top-2 border-l-2 border-t-2", "right-2 top-2 border-r-2 border-t-2", "bottom-2 left-2 border-b-2 border-l-2", "bottom-2 right-2 border-b-2 border-r-2"].map((c) => (
              <span key={c} aria-hidden="true" className={`absolute h-5 w-5 border-cyan-300 ${c}`} />
            ))}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-8">
              <p className="font-mono text-[11px] text-cyan-200">
                {failed ? "// halted" : `// ${stage.title.toLowerCase()} — ${stage.checks[checkIdx]}…`}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-mute">Overall progress</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-accent">{overall}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100} aria-label="Analysis progress">
            <div
              className={clsx("h-full rounded-full transition-[width] duration-500", failed ? "bg-danger" : "bg-accent")}
              style={{ width: `${overall}%`, boxShadow: `0 0 12px ${failed ? "var(--danger)" : "var(--accent)"}` }}
            />
          </div>

          {failed ? (
            <div className="rounded-xl border border-danger/40 bg-danger/10 p-3.5" role="alert">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-danger">Simulated analysis failure</h3>
                  <p className="mt-1 text-xs leading-relaxed text-mute">{error}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" size="sm" icon={RotateCcw} onClick={onRetry}>
                  Retry analysis
                </Button>
                <Button variant="ghost" size="sm" icon={X} onClick={onCancel}>
                  Back to selection
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" size="sm" icon={X} onClick={onCancel}>
                Cancel analysis
              </Button>
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={onRestart}>
                Restart
              </Button>
              <span className="ml-auto flex items-center gap-1.5 text-[11px] text-mute">
                <ShieldAlert size={13} className="text-violet" /> Simulation only — no real AI runs
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ---------- stages + log ---------- */}
      <div className="flex min-h-0 flex-col gap-4">
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Forensic pipeline</h2>
            <SimTag>Simulated</SimTag>
          </div>
          <ol className="space-y-1">
            {STAGES.map((s, i) => {
              const done = i < stageIdx || step >= TOTAL_STEPS;
              const active = i === stageIdx && !done;
              const Icon = getIcon(s.icon);
              return (
                <li
                  key={s.id}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors",
                    active ? (failed ? "border-danger/40 bg-danger/10" : "border-accent/40 bg-accent/5") : "border-transparent"
                  )}
                  aria-current={active ? "step" : undefined}
                >
                  <span
                    className={clsx(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs",
                      done ? "border-accent bg-accent text-on-accent" : active ? (failed ? "border-danger text-danger" : "border-accent text-accent") : "border-line text-mute"
                    )}
                  >
                    {done ? <Check size={14} /> : active && !failed ? <Loader2 size={14} className="animate-spin" /> : active ? <X size={14} /> : <Icon size={13} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={clsx("truncate text-sm", done || active ? "font-medium text-ink" : "text-mute")}>
                      {i + 1}. {s.title}
                    </p>
                    {active && !failed && <p className="truncate text-[11px] text-accent">{s.checks[checkIdx]}…</p>}
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-mute">{done ? "4/4" : active ? `${checkIdx}/4` : "0/4"}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="panel flex min-h-[200px] flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
            <Terminal size={14} className="text-accent" />
            <h3 className="text-sm font-semibold">Live inspection log</h3>
          </div>
          <div ref={logRef} className="scrollbar-thin max-h-64 min-h-0 flex-1 overflow-y-auto bg-black/30 p-3 font-mono text-[11px] leading-6 lg:max-h-none">
            {log.length === 0 && <p className="text-mute">Initialising…</p>}
            {log.map((l) => (
              <p key={l.i} className="fade-up truncate">
                <span className="text-mute">[{String(l.i + 1).padStart(2, "0")}]</span> <span className="text-ink/80">{l.text}</span>{" "}
                <span className={RESULT_STYLE[l.result]}>{l.note || RESULT_LABEL[l.result]}</span>
              </p>
            ))}
            {!failed && step < TOTAL_STEPS && <p className="caret text-accent">running</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
