import { useEffect, useMemo, useRef, useState } from "react";
import {
  Info,
  Sparkles,
  Loader2,
  AlertCircle,
} from "lucide-react";

import { useApp } from "../../context/AppContext.jsx";
import {
  analyzeSelectedRegion,
  verifyImageContext,
} from "../../services/api.js";

import ForensicCanvas from "./ForensicCanvas.jsx";
import FindingsPanel from "./FindingsPanel.jsx";
import ContextPanel from "./ContextPanel.jsx";

/* ============================================================
   1. VALIDATION HELPERS
============================================================ */

function isValidBox(box) {
  if (!box || typeof box !== "object" || Array.isArray(box)) {
    return false;
  }

  const { x, y, w, h } = box;

  return (
    [x, y, w, h].every(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value)
    ) &&
    x >= 0 &&
    y >= 0 &&
    w > 0 &&
    h > 0 &&
    x + w <= 1.001 &&
    y + h <= 1.001
  );
}

function isValidDimension(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  );
}

function isValidLocalizationScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function sameId(first, second) {
  if (first == null || second == null) {
    return first === second;
  }

  return String(first) === String(second);
}

function getErrorMessage(error, fallback) {
  if (
    typeof error?.message === "string" &&
    error.message.trim()
  ) {
    return error.message;
  }

  return fallback;
}

/* ============================================================
   2. IMAGE INSPECTION WORKSPACE
============================================================ */

export default function InspectionWorkspace({
  analysis,
  initialSelectedId = null,
  contextOnly = false,
}) {
  const {
    resolveImage,
    restoreImage,
    getOriginalFile,
    loadOriginalFile,
  } = useApp();

  const [selectedId, setSelectedId] = useState(
    initialSelectedId ?? null
  );

  const [hoveredId, setHoveredId] = useState(null);
  const [dimmed, setDimmed] = useState(() => new Set());

  // Selected-region examination.
  const [regionExplanation, setRegionExplanation] = useState("");
  const [regionLoading, setRegionLoading] = useState(false);
  const [regionError, setRegionError] = useState("");

  // Original image restoration.
  const [restoreError, setRestoreError] = useState("");

  // On-demand context verification.
  const [contextResult, setContextResult] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState("");

  // Prevent outdated context requests from updating another analysis.
  const contextRequestId = useRef(0);

  const analysisId = analysis?.id;

  /* ==========================================================
     3. FINDINGS
  ========================================================== */

  const findings = useMemo(() => {
    if (!Array.isArray(analysis?.findings)) {
      return [];
    }

    return analysis.findings.filter(
      (finding) =>
        finding &&
        typeof finding === "object" &&
        !Array.isArray(finding)
    );
  }, [analysis?.findings]);

  const selectedFinding = useMemo(
    () =>
      findings.find((finding) =>
        sameId(finding.id, selectedId)
      ) || null,
    [findings, selectedId]
  );

  /* ==========================================================
     4. IMAGE DIMENSIONS
  ========================================================== */

  const imageWidth = Number(analysis?.width);
  const imageHeight = Number(analysis?.height);

  const validDimensions =
    isValidDimension(imageWidth) &&
    isValidDimension(imageHeight);

  const aspect = validDimensions
    ? imageWidth / imageHeight
    : 1.5;

  /* ==========================================================
     5. IMAGE SOURCE
  ========================================================== */

  const imageData = resolveImage(analysis) || {};

  const src = imageData.src || null;
  const full = Boolean(imageData.full);

  /* ==========================================================
     6. INITIAL SELECTION
  ========================================================== */

  useEffect(() => {
    setSelectedId(initialSelectedId ?? null);
  }, [initialSelectedId, analysisId]);

  /* ==========================================================
     7. RESET DEPENDENT STATE
  ========================================================== */

  useEffect(() => {
    // Invalidate any previous context verification request.
    contextRequestId.current += 1;

    setHoveredId(null);
    setDimmed(new Set());

    setRegionExplanation("");
    setRegionError("");
    setRegionLoading(false);

    setRestoreError("");

    setContextResult(null);
    setContextError("");
    setContextLoading(false);
  }, [analysisId]);

  /* ==========================================================
     8. SELECTED REGION EXAMINATION
  ========================================================== */

  useEffect(() => {
    if (selectedId == null) {
      setRegionExplanation("");
      setRegionError("");
      setRegionLoading(false);

      return undefined;
    }

    let active = true;

    const examineRegion = async () => {
      setRegionExplanation("");
      setRegionError("");
      setRegionLoading(true);

      try {
        if (analysisId == null) {
          throw new Error(
            "Analysis information is unavailable."
          );
        }

        if (!selectedFinding) {
          throw new Error(
            "The selected finding could not be found."
          );
        }

        if (!validDimensions) {
          throw new Error(
            "Original image dimensions are unavailable."
          );
        }

        if (typeof getOriginalFile !== "function") {
          throw new Error(
            "Original image retrieval is not configured."
          );
        }

        if (typeof loadOriginalFile !== "function") {
          throw new Error(
            "Persistent image restoration is not configured."
          );
        }

        // First check memory, then IndexedDB.
        let file = getOriginalFile(analysisId);

        if (!file) {
          file = await loadOriginalFile(analysisId);
        }

        if (!active) return;

        if (!file) {
          throw new Error(
            "The original image could not be found. Please re-upload it from Analysis History."
          );
        }

        // Convert normalized coordinates into original pixels.
        const { x, y, w, h } = selectedFinding.box;

        const left = Math.max(
          0,
          Math.min(imageWidth, x * imageWidth)
        );

        const top = Math.max(
          0,
          Math.min(imageHeight, y * imageHeight)
        );

        const right = Math.max(
          left,
          Math.min(imageWidth, (x + w) * imageWidth)
        );

        const bottom = Math.max(
          top,
          Math.min(imageHeight, (y + h) * imageHeight)
        );

        const regionWidth = right - left;
        const regionHeight = bottom - top;

        if (
          !Number.isFinite(regionWidth) ||
          !Number.isFinite(regionHeight) ||
          regionWidth <= 0 ||
          regionHeight <= 0
        ) {
          throw new Error(
            "The selected region has invalid dimensions."
          );
        }

        const localizationScore =
          isValidLocalizationScore(
            selectedFinding.localizationScore
          )
            ? selectedFinding.localizationScore
            : undefined;

        const result = await analyzeSelectedRegion({
          file,
          x: left,
          y: top,
          width: regionWidth,
          height: regionHeight,
          localizationScore,
          priority: selectedFinding.severity,
          priorityNumber: selectedFinding.priorityNumber,
        });

        if (!active) return;

        const explanation = result?.explanation;

        if (
          typeof explanation !== "string" ||
          !explanation.trim()
        ) {
          throw new Error(
            "The region examination did not return an explanation."
          );
        }

        setRegionExplanation(explanation.trim());
      } catch (error) {
        if (!active) return;

        console.error(
          "Region examination failed:",
          error
        );

        setRegionError(
          getErrorMessage(
            error,
            "Unable to examine the selected region."
          )
        );
      } finally {
        if (active) {
          setRegionLoading(false);
        }
      }
    };

    examineRegion();

    return () => {
      active = false;
    };
  }, [
    selectedId,
    analysisId,
    selectedFinding,
    imageWidth,
    imageHeight,
    validDimensions,
    getOriginalFile,
    loadOriginalFile,
  ]);

  /* ==========================================================
     9. ON-DEMAND IMAGE CONTEXT VERIFICATION
  ========================================================== */

  const handleVerifyContext = async (forceRefresh = false) => {
    if (contextLoading) {
      return;
    }

    if (analysisId == null) {
      setContextError(
        "Analysis information is unavailable."
      );
      return;
    }

    if (
      typeof getOriginalFile !== "function" ||
      typeof loadOriginalFile !== "function"
    ) {
      setContextError(
        "Original image retrieval is not configured."
      );
      return;
    }

    const requestId = ++contextRequestId.current;

    setContextLoading(true);
    setContextError("");

    try {
      // Retrieve the original image from memory or IndexedDB.
      let file = getOriginalFile(analysisId);

      if (!file) {
        file = await loadOriginalFile(analysisId);
      }

      if (requestId !== contextRequestId.current) {
        return;
      }

      if (!file) {
        throw new Error(
          "The original image could not be found. Please re-upload it from Analysis History."
        );
      }

      const result = await verifyImageContext(
        file,
        forceRefresh
      );

      if (requestId !== contextRequestId.current) {
        return;
      }

      if (!result || typeof result !== "object") {
        throw new Error(
          "The context verification returned an invalid response."
        );
      }

      setContextResult(result);

      if (
        result.status === "error" ||
        result.status === "disabled"
      ) {
        setContextError(
          result.message ||
          "Context verification is currently unavailable."
        );
      }
    } catch (error) {
      if (requestId !== contextRequestId.current) {
        return;
      }

      console.error(
        "Image context verification failed:",
        error
      );

      setContextError(
        getErrorMessage(
          error,
          "Unable to verify image context. Please try again."
        )
      );
    } finally {
      if (requestId === contextRequestId.current) {
        setContextLoading(false);
      }
    }
  };

  /* ==========================================================
     10. IMAGE RESTORATION
  ========================================================== */

  const handleRestoreImage = async (file) => {
    if (!file || analysisId == null) {
      return;
    }

    if (typeof restoreImage !== "function") {
      setRestoreError(
        "Image restoration is not available."
      );
      return;
    }

    try {
      setRestoreError("");

      const restored = await restoreImage(
        analysisId,
        file
      );

      if (!restored) {
        setRestoreError(
          "Unable to restore the original image. Please try again."
        );
      }
    } catch (error) {
      console.error(
        "Image restoration failed:",
        error
      );

      setRestoreError(
        getErrorMessage(
          error,
          "Unable to restore the original image."
        )
      );
    }
  };

  /* ==========================================================
     11. SELECTION HANDLERS
  ========================================================== */

  const handleFindingSelect = (id) => {
    setSelectedId(id ?? null);
  };

  const handleFindingHover = (id) => {
    setHoveredId(id ?? null);
  };

  /* ==========================================================
     12. RENDERING
  ========================================================== */

  if (!analysis) {
    return null;
  }

    // Dedicated Context Verification route.
  if (contextOnly) {
    return (
      <div className="w-full">
        <ContextPanel
          analysis={analysis}
          contextResult={contextResult}
          contextLoading={contextLoading}
          contextError={contextError}
          onVerifyContext={handleVerifyContext}
          embedded
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* Image canvas and findings sidebar */}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">

        <div className="min-w-0">
          <ForensicCanvas
            src={src}
            fullRes={full}
            aspect={aspect}
            naturalWidth={
              validDimensions ? imageWidth : 1200
            }
            fileName={analysis?.fileName}
            findings={findings}
            selectedId={selectedId}
            onSelect={handleFindingSelect}
            hoveredId={hoveredId}
            onHover={handleFindingHover}
            dimmedIds={dimmed}
            onRestoreImage={handleRestoreImage}
          />
        </div>

        <div className="relative min-w-0">
          <FindingsPanel
            findings={findings}
            selectedId={selectedId}
            onSelect={handleFindingSelect}
            hoveredId={hoveredId}
            onHover={handleFindingHover}
            onDimmedChange={setDimmed}
            className="h-[460px] xl:absolute xl:inset-0 xl:h-auto"
          />
        </div>

      </div>

      {/* Original image restoration error */}

      {restoreError && (
        <div
          className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm text-amber-400"
          role="alert"
        >
          <AlertCircle
            size={16}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <p>{restoreError}</p>
        </div>
      )}

      {/* AI-assisted region examination */}

      {selectedId != null && (
        <section
          className="rounded-xl border border-line bg-surface-2 p-4"
          aria-live="polite"
          aria-busy={regionLoading}
        >
          <div className="mb-3 flex items-center gap-2">
            <Sparkles
              size={18}
              className="text-accent"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <h3 className="text-sm font-semibold">
                AI-Assisted Region Examination
              </h3>

              {selectedFinding?.title && (
                <p className="mt-0.5 truncate text-xs text-mute">
                  {selectedFinding.title}
                </p>
              )}
            </div>
          </div>

          {regionLoading && (
            <div className="flex items-center gap-2 text-sm text-mute">
              <Loader2
                size={16}
                className="shrink-0 animate-spin text-accent"
                aria-hidden="true"
              />
              Examining the original image and selected region...
            </div>
          )}

          {!regionLoading && regionError && (
            <div
              className="flex items-start gap-2 text-sm text-amber-400"
              role="alert"
            >
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />

              <p className="leading-relaxed">
                {regionError}
              </p>
            </div>
          )}

          {!regionLoading &&
            !regionError &&
            regionExplanation && (
              <div className="rounded-lg border border-line bg-panel p-3">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {regionExplanation}
                </p>
              </div>
            )}
        </section>
      )}

      {/* Forensic disclaimer */}

      {findings.length > 0 && (
        <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-mute">
          <Info
            size={13}
            className="mt-px shrink-0 text-violet"
            aria-hidden="true"
          />

          Highlighted regions represent areas identified by
          localization analysis. They indicate potentially
          manipulated or anomalous regions requiring further
          inspection and do not independently prove image
          manipulation.
        </p>
      )}

    </div>
  );
}