
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Trash2,
  ExternalLink,
  ImageOff,
  Upload,
  History as HistoryIcon,
  SearchX,
  Plus,
  Calendar,
  Crosshair,
  ArrowDownUp,
  Eraser,
  ScanFace,
  AlertCircle,
} from "lucide-react";

import { useApp } from "../context/AppContext.jsx";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { formatDate } from "../utils/imageUtils.js";

import {
  PageHeader,
  Panel,
} from "../components/common/Panel.jsx";

import Button from "../components/common/Button.jsx";
import Modal from "../components/common/Modal.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import { Badge } from "../components/common/Badges.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";

/* ============================================================
   1. SORTING AND FILTERING
============================================================ */

function getTimestamp(value) {
  const timestamp = new Date(value || 0).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

const SORTS = {
  newest: {
    label: "Newest first",
    fn: (a, b) =>
      getTimestamp(b.createdAt) - getTimestamp(a.createdAt),
  },

  oldest: {
    label: "Oldest first",
    fn: (a, b) =>
      getTimestamp(a.createdAt) - getTimestamp(b.createdAt),
  },

  findings: {
    label: "Most flagged regions",
    fn: (a, b) =>
      getFindingCount(b) - getFindingCount(a),
  },

  faces: {
    label: "Most detected faces",
    fn: (a, b) =>
      getFaceCount(b) - getFaceCount(a),
  },
};

const STATUS_FILTERS = [
  { id: "all", label: "All analyses" },
  { id: "flagged", label: "Regions flagged" },
  { id: "unflagged", label: "No regions flagged" },
];

const DEFAULT_PREFS = {
  category: "all",
  status: "all",
  sort: "newest",
};

function validatePrefs(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    typeof value.category !== "string" ||
    !STATUS_FILTERS.some((item) => item.id === value.status) ||
    !SORTS[value.sort]
  ) {
    return undefined;
  }

  return {
    category: value.category,
    status: value.status,
    sort: value.sort,
  };
}

/* ============================================================
   2. GENERAL HELPERS
============================================================ */

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function formatCategory(value) {
  if (!value || typeof value !== "string") {
    return "Uncategorized";
  }

  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getCategoryKey(entry) {
  return typeof entry?.category === "string"
    ? entry.category
    : "uncategorized";
}

function getCategoryLabel(entry) {
  return (
    entry?.categoryLabel ||
    entry?.categoryName ||
    formatCategory(entry?.category)
  );
}

function getFindingCount(entry) {
  return Array.isArray(entry?.findings)
    ? entry.findings.length
    : 0;
}

function isManipulationDetected(entry) {
  return entry?.localization?.manipulationDetected === true;
}

function getManipulationStatus(entry) {
  const status = entry?.localization?.manipulationDetected;

  if (status === true) return "flagged";
  if (status === false) return "unflagged";

  return "unavailable";
}

function getFlaggedArea(entry) {
  const value = entry?.localization?.flaggedAreaPercentage;

  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    ? value
    : null;
}

/* ============================================================
   3. AWS REKOGNITION HELPERS
============================================================ */

/**
 * The adapter stores face-detection information under
 * entry.faceDetection.
 *
 * These helpers only read saved results. They do not make
 * another AWS request or infer that a detected face is fake.
 */

function getFaceDetection(entry) {
  const faceDetection = entry?.faceDetection;

  return isObject(faceDetection)
    ? faceDetection
    : null;
}

function getDetectedFaces(entry) {
  const faces = getFaceDetection(entry)?.faces;

  return Array.isArray(faces)
    ? faces.filter(isObject)
    : [];
}

function getFaceCount(entry) {
  const faceDetection = getFaceDetection(entry);

  if (!faceDetection) {
    return 0;
  }

  const count = faceDetection.count;

  if (
    typeof count === "number" &&
    Number.isFinite(count) &&
    count >= 0
  ) {
    return count;
  }

  return getDetectedFaces(entry).length;
}

function hasFaceDetection(entry) {
  return Boolean(getFaceDetection(entry));
}

function getFaceDetectorLabel(entry) {
  const detector = getFaceDetection(entry)?.detector;

  if (typeof detector === "string" && detector.trim()) {
    return detector.trim();
  }

  return hasFaceDetection(entry)
    ? "Face detection"
    : "Unavailable";
}

function getFaceDetectionStatus(entry) {
  const detection = getFaceDetection(entry);

  if (!detection) {
    return "unavailable";
  }

  const status = String(detection.status || "").toLowerCase();

  if (
    ["error", "failed", "unavailable"].includes(status)
  ) {
    return "error";
  }

  if (
    ["success", "completed", "complete"].includes(status)
  ) {
    return "completed";
  }

  if (typeof detection.count === "number" || Array.isArray(detection.faces)) {
    return "completed";
  }

  return status || "available";
}

function getFaceConfidence(face) {
  const candidates = [
    face?.confidence,
    face?.detection_confidence,
    face?.detectionConfidence,
  ];

  const value = candidates.find(
    (candidate) =>
      typeof candidate === "number" &&
      Number.isFinite(candidate)
  );

  if (value === undefined) {
    return null;
  }

  // AWS Rekognition confidence is normally represented
  // on a 0–100 scale. Keep the original value unchanged.
  return value >= 0 && value <= 100
    ? value
    : null;
}

function getFaceConfidenceSummary(entry) {
  const values = getDetectedFaces(entry)
    .map(getFaceConfidence)
    .filter((value) => value !== null);

  if (values.length === 0) {
    return null;
  }

  const average =
    values.reduce((total, value) => total + value, 0) /
    values.length;

  return {
    average,
    available: values.length,
    total: getFaceCount(entry),
  };
}

function getFaceSearchText(entry) {
  const detection = getFaceDetection(entry);

  if (!detection) {
    return [];
  }

  const faces = getDetectedFaces(entry);

  const faceMetadata = faces.flatMap((face) => [
    face?.confidence,
    face?.detection_confidence,
    face?.detectionConfidence,
    face?.pose?.yaw,
    face?.pose?.pitch,
    face?.pose?.roll,
    face?.quality?.brightness,
    face?.quality?.sharpness,
  ]);

  return [
    detection.detector,
    detection.status,
    detection.message,
    detection.count,
    ...faceMetadata,
  ];
}

/* ============================================================
   4. SAVED CONTEXT HELPERS
============================================================ */

/**
 * A public figure name here represents saved search context.
 * It does not mean VeriSight identified the person.
 */

function getPublicFigureName(entry) {
  return (
    entry?.identity?.publicFigure?.name ||
    entry?.identity?.publicFigure?.information?.query ||
    entry?.context?.query ||
    ""
  );
}

function getSearchableText(entry) {
  const information =
    entry?.identity?.publicFigure?.information ||
    entry?.context ||
    {};

  const newsTitles = Array.isArray(information.news)
    ? information.news.map((item) => item?.title)
    : [];

  const sourceTitles = Array.isArray(information.sources)
    ? information.sources.map((item) => item?.title)
    : [];

  const findingText = Array.isArray(entry?.findings)
    ? entry.findings.flatMap((finding) => [
        finding?.id,
        finding?.title,
        finding?.description,
        finding?.detail,
        finding?.severity,
        finding?.priority,
      ])
    : [];

  return [
    entry?.fileName,
    entry?.category,
    getCategoryLabel(entry),
    entry?.id,
    getPublicFigureName(entry),

    information.wikipedia?.title,
    information.wikipedia?.description,
    information.wikipedia?.extract,

    ...newsTitles,
    ...sourceTitles,
    ...findingText,
    ...getFaceSearchText(entry),
  ]
    .filter(
      (item) =>
        item !== null &&
        item !== undefined &&
        ["string", "number"].includes(typeof item)
    )
    .join(" ")
    .toLowerCase();
}

/* ============================================================
   5. SELECT FIELD
============================================================ */

function SelectField({
  label,
  value,
  onChange,
  children,
  id,
}) {
  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className="sr-only">{label}</span>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none transition-colors hover:border-line-strong focus:border-accent/60"
      >
        {children}
      </select>
    </label>
  );
}

/* ============================================================
   6. AWS FACE DETECTION SUMMARY
============================================================ */

function FaceDetectionSummary({ entry }) {
  if (!hasFaceDetection(entry)) {
    return null;
  }

  const count = getFaceCount(entry);
  const status = getFaceDetectionStatus(entry);
  const detector = getFaceDetectorLabel(entry);
  const confidence = getFaceConfidenceSummary(entry);

  return (
    <div className="mt-2 rounded-lg border border-line bg-surface-2/70 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <ScanFace
          size={14}
          className="shrink-0 text-accent"
          aria-hidden="true"
        />

        <span className="text-xs font-semibold text-ink">
          {detector}
        </span>

        <Badge tone={status === "error" ? "danger" : "neutral"}>
          {status === "error"
            ? "Detection error"
            : status === "completed"
              ? "Completed"
              : "Saved result"}
        </Badge>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-mute">
        <span>
          <strong className="font-mono text-ink">
            {count}
          </strong>{" "}
          face{count === 1 ? "" : "s"} detected
        </span>

        {confidence && (
          <span>
            Average face confidence:{" "}
            <strong className="font-mono text-ink">
              {confidence.average.toFixed(1)}%
            </strong>
            <span className="ml-1">
              ({confidence.available}/{confidence.total} faces)
            </span>
          </span>
        )}
      </div>

      {typeof getFaceDetection(entry)?.message === "string" &&
        getFaceDetection(entry).message.trim() && (
          <p className="mt-1 text-[11px] text-mute">
            {getFaceDetection(entry).message}
          </p>
        )}
    </div>
  );
}

/* ============================================================
   7. HISTORY ROW
============================================================ */

function HistoryRow({
  entry,
  onOpen,
  onRemove,
}) {
  const {
    resolveImage,
    restoreImage,
  } = useApp();

  const fileRef = useRef(null);

  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState("");

  const imageData = resolveImage(entry) || {};

  const src = imageData.src || null;
  const full = Boolean(imageData.full);

  const manipulationStatus = getManipulationStatus(entry);
  const findingCount = getFindingCount(entry);
  const categoryLabel = getCategoryLabel(entry);
  const publicFigureName = getPublicFigureName(entry);
  const flaggedArea = getFlaggedArea(entry);

  const canRestoreOriginal =
    entry?.source === "upload" && !full;

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again.
    event.target.value = "";

    if (!file || restoring) {
      return;
    }

    setRestoreError("");
    setRestoring(true);

    try {
      await restoreImage(entry.id, file);
    } catch (error) {
      setRestoreError(
        error?.message || "Unable to restore the original image."
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <li className="panel fade-up group flex flex-col gap-3 p-3 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:gap-4">

      {/* Image preview */}

      <button
        type="button"
        onClick={onOpen}
        className="focus-ring relative h-32 w-full shrink-0 overflow-hidden rounded-xl bg-surface-3 sm:h-[76px] sm:w-28"
        aria-label={`Open ${entry.fileName || "analysis"}`}
      >
        {src ? (
          <img
            src={src}
            alt=""
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
        ) : (
          <span className="hatch flex h-full w-full flex-col items-center justify-center gap-1 text-mute">
            <ImageOff size={18} aria-hidden="true" />

            <span className="text-[10px]">
              No preview
            </span>
          </span>
        )}

        {!full && src && (
          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 font-mono text-[9px] text-amber-200">
            LOW-RES
          </span>
        )}
      </button>

      {/* Analysis information */}

      <div className="min-w-0 flex-1">

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="focus-ring max-w-full truncate rounded text-left text-sm font-semibold hover:text-accent"
          >
            {entry.fileName || "Untitled analysis"}
          </button>

          {manipulationStatus === "flagged" && (
            <Badge tone="danger">
              Regions flagged
            </Badge>
          )}

          {manipulationStatus === "unflagged" && (
            <Badge tone="accent">
              No regions flagged
            </Badge>
          )}

          {manipulationStatus === "unavailable" && (
            <Badge tone="neutral">
              Assessment unavailable
            </Badge>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
          <span className="flex items-center gap-1.5">
            <Crosshair size={13} aria-hidden="true" />
            {categoryLabel}
          </span>

          <span className="flex items-center gap-1.5">
            <Calendar size={13} aria-hidden="true" />
            {formatDate(entry.createdAt)}
          </span>

          <span className="flex items-center gap-1.5">
            <Crosshair size={13} aria-hidden="true" />
            {findingCount} region{findingCount === 1 ? "" : "s"}
          </span>
        </div>

        {/* AWS Rekognition face-detection results */}

        <FaceDetectionSummary entry={entry} />

        {/* User-supplied public context */}

        {publicFigureName && (
          <p className="mt-1.5 truncate text-[11px] text-mute">
            Public context searched for:{" "}
            <span className="font-medium text-ink">
              {publicFigureName}
            </span>
          </p>
        )}

        {/* Original image restoration */}

        {canRestoreOriginal && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-warn">
            <span>
              Original image unavailable after reload.
            </span>

            <input
              ref={fileRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />

            <button
              type="button"
              disabled={restoring}
              onClick={() => fileRef.current?.click()}
              className="focus-ring flex items-center gap-1 rounded font-semibold text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={11} aria-hidden="true" />
              {restoring ? "Restoring..." : "Re-upload"}
            </button>
          </div>
        )}

        {restoreError && (
          <p
            className="mt-1 flex items-center gap-1 text-[11px] text-danger"
            role="alert"
          >
            <AlertCircle size={12} aria-hidden="true" />
            {restoreError}
          </p>
        )}
      </div>

      {/* Localization information */}

      <div className="flex flex-col items-center gap-1 rounded-lg bg-surface-2 px-4 py-2">
        <span className="font-mono text-lg font-semibold tabular-nums">
          {flaggedArea !== null
            ? `${flaggedArea.toFixed(2)}%`
            : "N/A"}
        </span>

        <span className="text-[10px] text-mute">
          Flagged area
        </span>
      </div>

      {/* Actions */}

      <div className="flex items-center gap-1.5 sm:ml-2">
        <Button
          size="sm"
          variant="secondary"
          icon={ExternalLink}
          onClick={onOpen}
        >
          Open
        </Button>

        <Button
          size="icon"
          variant="ghost"
          aria-label={`Remove ${entry.fileName || "analysis"}`}
          title="Remove"
          onClick={onRemove}
          className="hover:!text-danger"
        >
          <Trash2 size={16} aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

/* ============================================================
   8. ANALYSIS HISTORY PAGE
============================================================ */

export default function AnalysisHistory() {
  const {
    route,
    history,
    openAnalysis,
    removeAnalysis,
    navigate,
    settings,
  } = useApp();

  /* ---------- State ---------- */

  const [prefs, setPrefs] = useLocalStorage(
    "ui.history",
    DEFAULT_PREFS,
    validatePrefs
  );

  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const [loading, setLoading] = useState(
    Boolean(settings?.animations)
  );

  /* ---------- Backend analyses ---------- */

  const backendHistory = useMemo(
    () =>
      (Array.isArray(history) ? history : []).filter(
        (item) => item?.analysisEngine === "backend"
      ),
    [history]
  );

  /* ---------- Dynamic categories ---------- */

  const categories = useMemo(() => {
    const categoryMap = new Map();

    backendHistory.forEach((entry) => {
      const key = getCategoryKey(entry);

      if (!categoryMap.has(key)) {
        categoryMap.set(key, getCategoryLabel(entry));
      }
    });

    return Array.from(categoryMap, ([key, label]) => ({
      key,
      label,
    })).sort((a, b) => a.label.localeCompare(b.label));
  }, [backendHistory]);

  /* ---------- Validate stored category filter ---------- */

  useEffect(() => {
    if (
      prefs.category !== "all" &&
      !categories.some(
        (category) => category.key === prefs.category
      )
    ) {
      setPrefs((current) => ({
        ...current,
        category: "all",
      }));
    }
  }, [categories, prefs.category, setPrefs]);

  /* ---------- Loading animation ---------- */

  useEffect(() => {
    if (!loading) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setLoading(false);
    }, 450);

    return () => clearTimeout(timer);
  }, [loading]);

  /* ---------- Navigation filters ---------- */

  useEffect(() => {
    if (route?.path !== "history") {
      return;
    }

    const params = route.params || {};

    if (params.status || params.sort) {
      setPrefs((current) => ({
        ...current,

        ...(params.status && {
          status: STATUS_FILTERS.some(
            (item) => item.id === params.status
          )
            ? params.status
            : "all",
        }),

        ...(params.sort && {
          sort: SORTS[params.sort]
            ? params.sort
            : current.sort,
        }),
      }));
    }
  }, [route, setPrefs]);

  /* ---------- Search, filter and sort ---------- */

  const results = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    return backendHistory
      .filter((entry) => {
        // Category filter.

        if (
          prefs.category !== "all" &&
          getCategoryKey(entry) !== prefs.category
        ) {
          return false;
        }

        // Manipulation localization status filter.

        if (
          prefs.status === "flagged" &&
          !isManipulationDetected(entry)
        ) {
          return false;
        }

        if (
          prefs.status === "unflagged" &&
          entry?.localization?.manipulationDetected !== false
        ) {
          return false;
        }

        // Search file, category, findings, AWS metadata,
        // and saved public context.

        if (!searchTerm) {
          return true;
        }

        return getSearchableText(entry).includes(searchTerm);
      })
      .sort(SORTS[prefs.sort].fn);
  }, [backendHistory, prefs, query]);

  /* ---------- Filter controls ---------- */

  const filtersActive =
    Boolean(query.trim()) ||
    prefs.category !== "all" ||
    prefs.status !== "all";

  const resetFilters = () => {
    setQuery("");

    setPrefs((current) => ({
      ...current,
      category: "all",
      status: "all",
    }));

    navigate("history");
  };

  /* ---------- Clear backend history ---------- */

  /**
   * Clear only backend analyses shown on this page.
   * This avoids calling clearHistory(), which clears the
   * complete history collection and may also remove demo entries.
   */
  const handleClearHistory = () => {
    backendHistory.forEach((entry) => {
      removeAnalysis(entry.id);
    });

    setConfirmClear(false);
  };

  /* ---------- Rendering ---------- */

  return (
    <div>
      <PageHeader
        eyebrow="Archive"
        title="Analysis history"
        description="Review your image forensic examinations, AWS face-detection results, localization findings and saved reports."
        actions={
          <>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => navigate("new")}
            >
              New analysis
            </Button>

            <Button
              variant="danger"
              icon={Eraser}
              disabled={backendHistory.length === 0}
              onClick={() => setConfirmClear(true)}
            >
              Clear all
            </Button>
          </>
        }
      />

      {/* Search and filters */}

      <Panel className="mb-4 p-3 sm:p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">

          {/* Search */}

          <label className="relative block md:col-span-2 xl:col-span-1">
            <span className="sr-only">
              Search history
            </span>

            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute"
              aria-hidden="true"
            />

            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search file, AWS findings, regions or context..."
              className="h-10 w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-mute focus:border-accent/60"
            />
          </label>

          {/* Category filter */}

          <SelectField
            id="f-cat"
            label="Filter by category"
            value={prefs.category}
            onChange={(value) =>
              setPrefs((current) => ({
                ...current,
                category: value,
              }))
            }
          >
            <option value="all">
              All categories
            </option>

            {categories.map((category) => (
              <option
                key={category.key}
                value={category.key}
              >
                {category.label}
              </option>
            ))}
          </SelectField>

          {/* Localization filter */}

          <SelectField
            id="f-status"
            label="Filter by localization status"
            value={prefs.status}
            onChange={(value) =>
              setPrefs((current) => ({
                ...current,
                status: value,
              }))
            }
          >
            {STATUS_FILTERS.map((status) => (
              <option
                key={status.id}
                value={status.id}
              >
                {status.label}
              </option>
            ))}
          </SelectField>

          {/* Sorting */}

          <SelectField
            id="f-sort"
            label="Sort by"
            value={prefs.sort}
            onChange={(value) =>
              setPrefs((current) => ({
                ...current,
                sort: value,
              }))
            }
          >
            {Object.entries(SORTS).map(([key, sort]) => (
              <option key={key} value={key}>
                {sort.label}
              </option>
            ))}
          </SelectField>
        </div>

        {/* Result count */}

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-mute">
          <ArrowDownUp size={13} aria-hidden="true" />

          <span aria-live="polite">
            Showing{" "}
            <span className="font-mono text-ink">
              {results.length}
            </span>{" "}
            of{" "}
            <span className="font-mono text-ink">
              {backendHistory.length}
            </span>{" "}
            backend analyses
          </span>

          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="focus-ring ml-auto rounded font-medium text-accent hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </Panel>

      {/* History results */}

      {loading ? (
        <div
          className="space-y-3"
          role="status"
          aria-label="Loading history"
        >
          {[0, 1, 2, 3].map((index) => (
            <Skeleton
              key={index}
              className="h-24"
            />
          ))}
        </div>
      ) : backendHistory.length === 0 ? (
        <Panel>
          <EmptyState
            icon={HistoryIcon}
            title="No backend analyses yet"
            message="Your forensic analysis history is empty. Upload an image to begin your first examination."
            action={
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => navigate("new")}
              >
                Start new analysis
              </Button>
            }
          />
        </Panel>
      ) : results.length === 0 ? (
        <Panel>
          <EmptyState
            icon={SearchX}
            title="No analyses match your filters"
            message="Try a different search term or reset the filters to see your analyses."
            action={
              <Button
                variant="secondary"
                onClick={resetFilters}
              >
                Reset filters
              </Button>
            }
          />
        </Panel>
      ) : (
        <ul className="space-y-3">
          {results.map((entry) => (
            <HistoryRow
              key={entry.id}
              entry={entry}
              onOpen={() => openAnalysis(entry.id)}
              onRemove={() => removeAnalysis(entry.id)}
            />
          ))}
        </ul>
      )}

      {/* Clear history confirmation */}

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        icon={Trash2}
        tone="danger"
        title="Clear backend analysis history?"
        description={`This will permanently remove ${backendHistory.length} backend analysis record${backendHistory.length === 1 ? "" : "s"} from this browser. This action cannot be undone.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmClear(false)}
              data-autofocus
            >
              Cancel
            </Button>

            <Button
              variant="danger"
              icon={Trash2}
              onClick={handleClearHistory}
            >
              Yes, clear backend history
            </Button>
          </>
        }
      >
        <p className="text-sm text-mute">
          This removes the backend analysis records shown on this page.
          Other history entries, settings and theme preferences are kept.
        </p>
      </Modal>
    </div>
  );
}
