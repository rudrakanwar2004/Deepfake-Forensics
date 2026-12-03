
import { useEffect, useMemo, useRef, useState } from "react";
import {
  HelpCircle,
  Scale,
  Copy,
  BrainCircuit,
  CheckCircle2,
  Sparkles,
  LoaderCircle,
  AlertCircle,
  Eye,
  ShieldAlert,
  GitCompareArrows,
} from "lucide-react";

import { useApp } from "../../context/AppContext.jsx";
import Button from "../common/Button.jsx";

/* ============================================================
   1. HELPERS
============================================================ */

function getText(value, fallback = "") {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function getScore(result, key) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    return null;
  }

  const matchingKey = Object.keys(result).find(
    (item) => item.toLowerCase() === key.toLowerCase()
  );

  if (!matchingKey) return null;

  const value = result[matchingKey];

  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    ? value
    : null;
}

function getPrediction(result) {
  const value = result?.prediction;

  if (typeof value !== "string") return null;

  const normalized = value.trim().toUpperCase();

  return ["REAL", "FAKE", "UNCERTAIN"].includes(normalized)
    ? normalized
    : null;
}

function formatScore(value) {
  return typeof value === "number"
    ? `${value.toFixed(2)}%`
    : "Unavailable";
}

function getPredictionLabel(value) {
  if (value === "REAL") return "Real";
  if (value === "FAKE") return "Fake";
  if (value === "UNCERTAIN") return "Uncertain";

  return "Unavailable";
}

function getPredictionStyle(value) {
  if (value === "REAL") {
    return "border-accent/30 bg-accent/10 text-accent";
  }

  if (value === "FAKE") {
    return "border-danger/30 bg-danger/10 text-danger";
  }

  return "border-line bg-surface-2 text-mute";
}

function getValidList(items) {
  return Array.isArray(items)
    ? items.filter(
        (item) =>
          typeof item === "string" &&
          item.trim().length > 0
      )
    : [];
}

/* ============================================================
   2. TYPEWRITER HOOK
============================================================ */

function useTypewriter(text, animationKey, speed = 18) {
  const [visibleLength, setVisibleLength] = useState(0);

  useEffect(() => {
    const content =
      typeof text === "string" ? text : "";

    setVisibleLength(0);

    if (!content) return undefined;

    const prefersReducedMotion =
      window.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
      )?.matches;

    if (prefersReducedMotion) {
      setVisibleLength(content.length);
      return undefined;
    }

    let position = 0;

    const timer = window.setInterval(() => {
      position = Math.min(position + 3, content.length);

      setVisibleLength(position);

      if (position >= content.length) {
        window.clearInterval(timer);
      }
    }, speed);

    return () => window.clearInterval(timer);
  }, [text, animationKey, speed]);

  return visibleLength;
}

/* ============================================================
   3. ANIMATED SECTION
============================================================ */

function AnimatedSection({
  children,
  delay = 0,
  className = "",
}) {
  return (
    <div
      className={`fade-up ${className}`}
      style={{
        animationDelay: `${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

/* ============================================================
   4. OBSERVATION CARD
============================================================ */

function ObservationCard({
  label,
  value,
  wide = false,
  delay = 0,
}) {
  const displayValue =
    value !== undefined &&
    value !== null &&
    String(value).trim()
      ? String(value)
      : "Unavailable";

  return (
    <AnimatedSection
      delay={delay}
      className={`
        panel-inset p-3
        transition-colors duration-300
        hover:border-line-strong
        ${wide ? "sm:col-span-2" : ""}
      `}
    >
      <p className="hud-label">
        {label}
      </p>

      <p className="mt-1 break-words text-sm leading-relaxed">
        {displayValue}
      </p>
    </AnimatedSection>
  );
}

/* ============================================================
   5. FINDING LIST
============================================================ */

function FindingList({
  title,
  items,
  icon: Icon = AlertCircle,
  color = "text-violet",
  delay = 0,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const validItems = getValidList(items);

  if (validItems.length === 0) {
    return null;
  }

  return (
    <AnimatedSection delay={delay}>
      <div>
        <h4
          className={`mb-3 flex items-center gap-2 text-sm font-semibold ${color}`}
        >
          <Icon size={15} aria-hidden="true" />
          {title}
        </h4>

        <ul className="space-y-2">
          {validItems.map((item, index) => (
            <li
              key={`${index}-${item}`}
              className="fade-up flex gap-2 rounded-lg border border-line/60 bg-surface-2/40 p-3 text-sm leading-relaxed text-ink/90"
              style={{
                animationDelay: `${delay + 40 + index * 70}ms`,
              }}
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet" />

              <span className="min-w-0 break-words">
                {item}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </AnimatedSection>
  );
}

/* ============================================================
   6. CLASSIFIER EVIDENCE
============================================================ */

function ClassifierEvidence({ classifiers }) {
  const cifake = classifiers?.cifake;
  const stylegan = classifiers?.stylegan;
  const aggregate = classifiers?.aggregate;

  const cifakePrediction = getPrediction(cifake);
  const styleganPrediction = getPrediction(stylegan);
  const aggregatePrediction = getPrediction(aggregate);

  const cifakeReal = getScore(cifake, "REAL");
  const cifakeFake = getScore(cifake, "FAKE");

  const styleganReal = getScore(stylegan, "REAL");
  const styleganFake = getScore(stylegan, "FAKE");

  const modelsAgree =
    typeof aggregate?.models_agree === "boolean"
      ? aggregate.models_agree
      : cifakePrediction && styleganPrediction
        ? cifakePrediction === styleganPrediction
        : null;

  const hasClassifierData = Boolean(
    cifake ||
    stylegan ||
    aggregate
  );

  if (!hasClassifierData) {
    return null;
  }

  return (
    <AnimatedSection delay={160}>
      <section className="space-y-3">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold">
            <GitCompareArrows
              size={15}
              className="text-accent"
              aria-hidden="true"
            />
            Trained classifier evidence
          </h4>

          <p className="mt-1 text-xs text-mute">
            Supporting outputs from the CIFAKE and StyleGAN models.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {/* CIFAKE */}

          <div className="panel-inset space-y-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                CIFAKE
              </p>

              {cifakePrediction && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getPredictionStyle(cifakePrediction)}`}
                >
                  {getPredictionLabel(cifakePrediction)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-mute">
                  Real
                </p>

                <p className="mt-1 font-mono text-sm font-semibold text-accent">
                  {formatScore(cifakeReal)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-mute">
                  Fake
                </p>

                <p className="mt-1 font-mono text-sm font-semibold text-danger">
                  {formatScore(cifakeFake)}
                </p>
              </div>
            </div>
          </div>

          {/* StyleGAN */}

          <div className="panel-inset space-y-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                StyleGAN
              </p>

              {styleganPrediction && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getPredictionStyle(styleganPrediction)}`}
                >
                  {getPredictionLabel(styleganPrediction)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-mute">
                  Real
                </p>

                <p className="mt-1 font-mono text-sm font-semibold text-accent">
                  {formatScore(styleganReal)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-mute">
                  Fake
                </p>

                <p className="mt-1 font-mono text-sm font-semibold text-danger">
                  {formatScore(styleganFake)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Agreement and aggregate */}

        <div className="rounded-lg border border-line bg-surface-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold">
              Model comparison
            </p>

            {aggregatePrediction && (
              <span
                className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${getPredictionStyle(aggregatePrediction)}`}
              >
                Aggregate: {getPredictionLabel(aggregatePrediction)}
              </span>
            )}
          </div>

          <p className="mt-2 text-xs text-mute">
            {modelsAgree === true
              ? "Both trained classifiers produced the same prediction."
              : modelsAgree === false
                ? "The two classifiers disagree. The combined assessment should be interpreted cautiously."
                : "Agreement information is unavailable."}
          </p>
        </div>

        <p className="text-[10px] leading-relaxed text-mute">
          These values are model output scores, not calibrated
          probabilities of authenticity. They are supporting
          evidence and should be interpreted with the other
          forensic findings.
        </p>
      </section>
    </AnimatedSection>
  );
}

/* ============================================================
   7. EXPLANATION PANEL
============================================================ */

export default function ExplanationPanel({ analysis }) {
  const { toast } = useApp();

  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);

  const copyTimer = useRef(null);

  const explanation = analysis?.explanation || {};
  const visual = analysis?.visualExamination || {};

  const classifiers = analysis?.classifiers || {};

  // Support both the normalized adapter format and the
  // original backend response format.
  const summary =
    getText(explanation.summary) ||
    getText(explanation.text) ||
    "No explanation is available for this examination.";

  const limitations = getText(explanation.limitations);

  const reasons = getValidList(explanation.reasons);
  const inconsistencies = getValidList(
    explanation.inconsistencies
  );
  const unverified = getValidList(explanation.unverified);

  const hasVisualData = Boolean(
    visual.photoStyle ||
    visual.peopleCount !== undefined &&
      visual.peopleCount !== null ||
    visual.mainSubject ||
    visual.visualDescription
  );

  const animationKey = useMemo(
    () =>
      `${analysis?.id || analysis?.fileName || "analysis"}-${summary}`,
    [analysis?.id, analysis?.fileName, summary]
  );

  const visibleLength = useTypewriter(
    summary,
    animationKey,
    18
  );

  const isTyping = visibleLength < summary.length;

  const explanationProvider =
    getText(explanation.provider, "Ollama / Gemma");

  const faceDetection =
    analysis?.faceDetection ||
    analysis?.identity?.faceDetection ||
    analysis?.identity?.face_detection ||
    null;

  const faceCount =
    faceDetection?.faceCount ??
    faceDetection?.face_count ??
    null;

  const hasLimitations = Boolean(limitations);

  /* ==========================================================
     8. CLIPBOARD CLEANUP
  ========================================================== */

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        window.clearTimeout(copyTimer.current);
      }
    };
  }, []);

  /* ==========================================================
     9. BUILD REPORT
  ========================================================== */

  const buildReport = () => {
    const cifake = classifiers?.cifake;
    const stylegan = classifiers?.stylegan;
    const aggregate = classifiers?.aggregate;

    const cifakePrediction = getPrediction(cifake);
    const styleganPrediction = getPrediction(stylegan);
    const aggregatePrediction = getPrediction(aggregate);

    const modelsAgree =
      typeof aggregate?.models_agree === "boolean"
        ? aggregate.models_agree
        : cifakePrediction && styleganPrediction
          ? cifakePrediction === styleganPrediction
          : null;

    const report = [
      "VERISIGHT — FORENSIC ASSESSMENT",
      `Image: ${analysis?.fileName || "Image"}`,
      "",
      "VISUAL EXAMINATION",
      `Photo style: ${getText(visual.photoStyle, "Unavailable")}`,
      `People count: ${visual.peopleCount ?? "Unavailable"}`,
      `Main subject: ${getText(visual.mainSubject, "Unavailable")}`,
      `Description: ${getText(visual.visualDescription, "Unavailable")}`,
      "",
      "TRAINED CLASSIFIER RESULTS",
      `CIFAKE prediction: ${getPredictionLabel(cifakePrediction)}`,
      `CIFAKE Real score: ${formatScore(getScore(cifake, "REAL"))}`,
      `CIFAKE Fake score: ${formatScore(getScore(cifake, "FAKE"))}`,
      "",
      `StyleGAN prediction: ${getPredictionLabel(styleganPrediction)}`,
      `StyleGAN Real score: ${formatScore(getScore(stylegan, "REAL"))}`,
      `StyleGAN Fake score: ${formatScore(getScore(stylegan, "FAKE"))}`,
      "",
      `Models agree: ${
        modelsAgree === null
          ? "Unavailable"
          : modelsAgree
            ? "Yes"
            : "No"
      }`,
      `Aggregate prediction: ${getPredictionLabel(aggregatePrediction)}`,
      "",
      "FACE DETECTION",
      `Faces detected: ${faceCount ?? "Unavailable"}`,
      `Detector: ${getText(faceDetection?.detector, "Unavailable")}`,
      "",
      "UNIFIED FORENSIC EXPLANATION",
      summary,
      "",
      "SUPPORTING REASONS",
      ...(reasons.length
        ? reasons.map((item) => `- ${item}`)
        : ["None specified."]),
      "",
      "INCONSISTENCIES",
      ...(inconsistencies.length
        ? inconsistencies.map((item) => `- ${item}`)
        : ["None specified."]),
      "",
      "LIMITATIONS",
      limitations || "Not specified.",
      "",
      "INFORMATION NOT INDEPENDENTLY VERIFIED",
      ...(unverified.length
        ? unverified.map((item) => `- ${item}`)
        : ["None specified."]),
      "",
      "DISCLAIMER",
      "Classifier scores are model outputs and are not calibrated probabilities. Face detection and localization do not independently establish manipulation or authenticity. This report is supplementary forensic analysis.",
    ];

    return report.join("\n");
  };

  /* ==========================================================
     10. COPY REPORT
  ========================================================== */

  const handleCopy = async () => {
    if (copying) return;

    if (!navigator.clipboard?.writeText) {
      toast({
        type: "error",
        title: "Copy unavailable",
        message: "Your browser does not support clipboard access.",
      });

      return;
    }

    try {
      setCopying(true);

      await navigator.clipboard.writeText(buildReport());

      setCopied(true);

      toast({
        type: "success",
        title: "Report copied",
        message: "The complete forensic report is on your clipboard.",
      });

      if (copyTimer.current) {
        window.clearTimeout(copyTimer.current);
      }

      copyTimer.current = window.setTimeout(() => {
        setCopied(false);
      }, 2200);
    } catch {
      toast({
        type: "error",
        title: "Copy failed",
        message: "Your browser blocked clipboard access.",
      });
    } finally {
      setCopying(false);
    }
  };

  /* ==========================================================
     11. RENDER
  ========================================================== */

  return (
    <div className="space-y-5 p-4 sm:p-5">

      {/* HEADER */}

      <AnimatedSection>
        <div className="flex flex-wrap items-center gap-3">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet/20 bg-violet/10 text-violet">
            <BrainCircuit size={19} aria-hidden="true" />

            <span className="absolute -right-1 -top-1 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-40" />

              <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-surface bg-accent" />
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">
                AI forensic explanation
              </h3>

              <span className="flex items-center gap-1 rounded-full border border-violet/20 bg-violet/5 px-2 py-0.5 text-[9px] font-medium text-violet">
                <Sparkles size={10} aria-hidden="true" />
                AI INSIGHTS
              </span>
            </div>

            <p className="mt-0.5 text-xs text-mute">
              Interpretation of the available forensic findings.
            </p>
          </div>

          <Button
            size="sm"
            variant="secondary"
            icon={copied ? CheckCircle2 : Copy}
            onClick={handleCopy}
            disabled={copying}
          >
            {copying
              ? "Copying..."
              : copied
                ? "Copied"
                : "Copy report"}
          </Button>
        </div>
      </AnimatedSection>

      {/* EXECUTIVE SUMMARY */}

      <AnimatedSection delay={100}>
        <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-accent/5 p-4 sm:p-5">
          <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-accent/10 blur-3xl" />

          <div className="relative">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-accent">
                <Sparkles size={13} aria-hidden="true" />
                Unified forensic explanation
              </p>

              <span className="flex items-center gap-1.5 text-[10px] text-mute">
                {isTyping ? (
                  <>
                    <LoaderCircle
                      size={11}
                      className="animate-spin text-accent"
                      aria-hidden="true"
                    />
                    Displaying explanation
                  </>
                ) : (
                  <>
                    <CheckCircle2
                      size={11}
                      className="text-accent"
                      aria-hidden="true"
                    />
                    Explanation ready
                  </>
                )}
              </span>
            </div>

            <p className="text-sm leading-7 text-ink sm:text-[15px]">
              <span className="sr-only">
                {summary}
              </span>

              <span aria-hidden="true">
                {summary.slice(0, visibleLength)}
              </span>

              {isTyping && (
                <span
                  aria-hidden="true"
                  className="ml-1 inline-block h-4 w-[2px] translate-y-[3px] animate-pulse rounded-full bg-accent"
                />
              )}
            </p>

            <p className="mt-3 text-[10px] text-mute">
              Generated using {explanationProvider}
            </p>
          </div>
        </div>
      </AnimatedSection>

      {/* TRAINED CLASSIFIER EVIDENCE */}

      <ClassifierEvidence classifiers={classifiers} />

      {/* VISUAL EXAMINATION */}

      {hasVisualData && (
        <AnimatedSection delay={180}>
          <div className="space-y-3">
            <div>
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                <Eye
                  size={15}
                  className="text-accent"
                  aria-hidden="true"
                />
                Visual Examination
              </h4>

              <p className="mt-1 text-xs text-mute">
                Observations generated from the original image.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ObservationCard
                label="Photo style"
                value={visual.photoStyle}
                delay={220}
              />

              <ObservationCard
                label="People detected"
                value={
                  visual.peopleCount !== undefined &&
                  visual.peopleCount !== null
                    ? visual.peopleCount
                    : "Unavailable"
                }
                delay={280}
              />

              <ObservationCard
                label="Main subject"
                value={visual.mainSubject}
                wide
                delay={340}
              />

              <ObservationCard
                label="Visual description"
                value={visual.visualDescription}
                wide
                delay={400}
              />
            </div>
          </div>
        </AnimatedSection>
      )}

      {/* SUPPORTING REASONS */}

      <FindingList
        title="Supporting forensic reasons"
        items={reasons}
        icon={CheckCircle2}
        color="text-accent"
        delay={440}
      />

      {/* INCONSISTENCIES */}

      <FindingList
        title="Detected inconsistencies"
        items={inconsistencies}
        icon={AlertCircle}
        color="text-violet"
        delay={480}
      />

      {/* LIMITATIONS */}

      {hasLimitations && (
        <AnimatedSection delay={520}>
          <div className="rounded-xl border border-violet/30 bg-violet/5 p-4">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet">
              <Scale size={15} aria-hidden="true" />
              Limitations
            </h4>

            <p className="text-sm leading-relaxed text-ink/90">
              {limitations}
            </p>
          </div>
        </AnimatedSection>
      )}

      {/* UNVERIFIED INFORMATION */}

      <FindingList
        title="Information not independently verified"
        items={unverified}
        icon={HelpCircle}
        color="text-violet"
        delay={560}
      />

      {/* FACE DETECTION CONTEXT */}

      {faceCount !== null && (
        <AnimatedSection delay={600}>
          <div className="rounded-xl border border-line bg-surface-2/40 p-4">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert
                size={15}
                className="text-violet"
                aria-hidden="true"
              />
              Face detection information
            </h4>

            <p className="text-xs leading-relaxed text-mute">
              The face detection system identified {faceCount}{" "}
              {faceCount === 1 ? "face" : "faces"} in the image.
              This is a detection result only and does not establish
              the identity of any person or indicate whether the
              image is authentic.
            </p>
          </div>
        </AnimatedSection>
      )}

      {/* FINAL DISCLAIMER */}

      <AnimatedSection delay={660}>
        <div className="flex items-start gap-3 rounded-lg border border-line p-3">
          <CheckCircle2
            size={17}
            className="mt-0.5 shrink-0 text-accent"
            aria-hidden="true"
          />

          <p className="text-xs leading-relaxed text-mute">
            This explanation interprets the available visual
            examination, trained classifier, localization and
            facial-region findings. The trained models provide
            primary forensic evidence, while the vision model
            assists with interpretation. No individual finding
            independently establishes image authenticity.
          </p>
        </div>
      </AnimatedSection>

    </div>
  );
}
