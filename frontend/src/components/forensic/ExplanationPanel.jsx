import { useEffect, useRef, useState } from "react";
import { Sparkles, AlertTriangle, CheckCircle2, HelpCircle, Scale, Copy, RefreshCw, Loader2, BrainCircuit } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";
import Button from "../common/Button.jsx";
import { SimTag } from "../common/Badges.jsx";
import { SkeletonLines } from "../common/Skeleton.jsx";

const THINKING = [
  "Collecting module outputs…",
  "Ranking inconsistencies by confidence…",
  "Drafting plain-English summary…",
  "Adding limitations & caveats…",
];

function Typewriter({ text, enabled }) {
  const [n, setN] = useState(enabled ? 0 : text.length);
  useEffect(() => {
    if (!enabled) {
      setN(text.length);
      return undefined;
    }
    setN(0);
    const id = setInterval(() => setN((v) => (v >= text.length ? (clearInterval(id), v) : v + 3)), 16);
    return () => clearInterval(id);
  }, [text, enabled]);
  return <span className={n < text.length ? "caret" : ""}>{text.slice(0, n)}</span>;
}

function Section({ icon: Icon, tone, title, items, delay }) {
  return (
    <div className="fade-up" style={{ animationDelay: `${delay}ms` }}>
      <h4 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${tone}`}>
        <Icon size={15} aria-hidden="true" /> {title}
      </h4>
      <ul className="space-y-1.5">
        {items.map((t) => (
          <li key={t} className="flex gap-2 text-sm leading-relaxed text-ink/90">
            <span className={`mt-2 h-1 w-1 shrink-0 rounded-full bg-current ${tone}`} aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ExplanationPanel({ analysis }) {
  const { settings, toast } = useApp();
  const [phase, setPhase] = useState("idle"); // idle | loading | ready
  const [msg, setMsg] = useState(0);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const generate = () => {
    timers.current.forEach(clearTimeout);
    setPhase("loading");
    setMsg(0);
    const total = settings.animations ? 1800 : 300;
    THINKING.forEach((_, i) => timers.current.push(setTimeout(() => setMsg(i), (total / THINKING.length) * i)));
    timers.current.push(setTimeout(() => setPhase("ready"), total));
  };

  const ex = analysis.explanation;

  const copy = async () => {
    const text = [
      `Simulated forensic assessment — ${analysis.fileName}`,
      "",
      ex.summary,
      "",
      "Supporting reasons:",
      ...ex.reasons.map((r) => `- ${r}`),
      "",
      "Inconsistencies:",
      ...ex.inconsistencies.map((r) => `- ${r}`),
      "",
      "Could not be verified:",
      ...ex.unverified.map((r) => `- ${r}`),
      "",
      `Limitations: ${ex.limitations}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ type: "success", title: "Explanation copied", message: "Mock assessment text is on your clipboard." });
    } catch {
      toast({ type: "error", title: "Copy failed", message: "Your browser blocked clipboard access." });
    }
  };

  return (
    <div className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet/10 text-violet">
          <BrainCircuit size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">AI-style explanation</h3>
          <p className="text-xs text-mute">Written locally from pre-defined templates — no language model or API is used.</p>
        </div>
        <SimTag>Mock text</SimTag>
        {phase === "ready" && (
          <>
            <Button size="sm" variant="ghost" icon={Copy} onClick={copy}>
              Copy
            </Button>
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={generate}>
              Regenerate
            </Button>
          </>
        )}
      </div>

      {phase === "idle" && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-surface-2/40 px-4 py-10 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <Sparkles size={22} />
          </span>
          <p className="max-w-md text-sm text-mute">Generate a plain-English explanation of this simulated assessment, tailored to the selected analysis.</p>
          <Button className="mt-5" variant="primary" icon={Sparkles} onClick={generate}>
            Generate Explanation
          </Button>
        </div>
      )}

      {phase === "loading" && (
        <div className="space-y-5 rounded-xl border border-line bg-surface-2/40 p-5" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-sm text-accent">
            <Loader2 size={16} className="animate-spin" /> {THINKING[msg]}
          </p>
          <SkeletonLines lines={3} />
          <SkeletonLines lines={4} />
        </div>
      )}

      {phase === "ready" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-accent/30 bg-accent/5 p-4">
            <p className="hud-label mb-2 text-accent">Executive summary</p>
            <p className="text-sm leading-relaxed sm:text-[15px]">
              <Typewriter text={ex.summary} enabled={settings.animations} />
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <Section icon={CheckCircle2} tone="text-accent" title="Main reasons supporting the assessment" items={ex.reasons} delay={100} />
            <Section icon={AlertTriangle} tone="text-warn" title="Important inconsistencies found" items={ex.inconsistencies} delay={200} />
            <Section icon={HelpCircle} tone="text-violet" title="Could not be verified" items={ex.unverified} delay={300} />
            <div className="fade-up rounded-xl border border-violet/30 bg-violet/5 p-4" style={{ animationDelay: "400ms" }}>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet">
                <Scale size={15} aria-hidden="true" /> Limitations
              </h4>
              <p className="text-sm leading-relaxed text-ink/90">{ex.limitations}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
