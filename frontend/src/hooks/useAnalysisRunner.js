import { useCallback, useEffect, useRef, useState } from "react";
import { STAGES, CATEGORIES } from "../data/mockAnalyses.js";

export const CHECKS_PER_STAGE = 4;
export const TOTAL_STEPS = STAGES.length * CHECKS_PER_STAGE;

/**
 * Drives the simulated multi-stage analysis. One "step" = one check inside one stage.
 * status: idle | running | error | done
 */
export function useAnalysisRunner({ fast = false, onComplete }) {
  const [state, setState] = useState({ status: "idle", step: 0, failAt: null, error: null });
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  const start = useCallback(({ fail = false } = {}) => {
    const failAt = fail ? 6 + Math.floor(Math.random() * 12) : null;
    setState({ status: "running", step: 0, failAt, error: null });
  }, []);

  const cancel = useCallback(() => setState({ status: "idle", step: 0, failAt: null, error: null }), []);
  const reset = cancel;

  useEffect(() => {
    if (state.status !== "running") return undefined;

    if (state.failAt !== null && state.step >= state.failAt) {
      const t = setTimeout(
        () =>
          setState((s) => ({
            ...s,
            status: "error",
            error: `Simulated worker timeout during “${STAGES[Math.min(STAGES.length - 1, Math.floor(s.step / CHECKS_PER_STAGE))].title}”. No real processing was running — this failure demonstrates the retry flow.`,
          })),
        350
      );
      return () => clearTimeout(t);
    }

    if (state.step >= TOTAL_STEPS) {
      const t = setTimeout(() => {
        setState((s) => ({ ...s, status: "done" }));
        completeRef.current?.();
      }, 700);
      return () => clearTimeout(t);
    }

    const base = fast ? 200 : 430;
    const jitter = 0.7 + ((state.step * 37) % 10) / 16;
    const t = setTimeout(() => setState((s) => ({ ...s, step: s.step + 1 })), base * jitter);
    return () => clearTimeout(t);
  }, [state.status, state.step, state.failAt, fast]);

  return { ...state, start, cancel, reset };
}

/** Deterministic log lines for steps [0, step) — derived, so cancel/restart just works. */
export function buildLog(analysis, step) {
  if (!analysis) return [];
  const lines = [];
  const hasFindings = analysis.findings.length > 0;
  for (let i = 0; i < Math.min(step, TOTAL_STEPS); i++) {
    const stageIdx = Math.floor(i / CHECKS_PER_STAGE);
    const checkIdx = i % CHECKS_PER_STAGE;
    const stage = STAGES[stageIdx];
    let result = "ok";
    let note = "";
    if (stageIdx >= 1 && stageIdx <= 3 && hasFindings && (i + analysis.findings.length) % 3 === 0) result = "flag";
    if (stageIdx === 0 && checkIdx === 3) note = `→ ${CATEGORIES[analysis.category].label}`;
    if (stageIdx === 4 && analysis.context.status === "na" && checkIdx < 2) result = "skip";
    if (stageIdx === 1 && ["landscape", "cgi"].includes(analysis.category) && checkIdx < 3) result = "skip";
    lines.push({ i, stage: stage.title, text: stage.checks[checkIdx], result, note });
  }
  return lines;
}
