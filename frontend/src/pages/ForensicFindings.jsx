
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Search,
  Microscope,
  ScanSearch,
  Plus,
  SearchX,
  CalendarDays,
  Image as ImageIcon,
  ScanFace,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";

import { useApp } from "../context/AppContext.jsx";

import {
  PageHeader,
  Panel,
  PanelHeader,
} from "../components/common/Panel.jsx";

import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import AnalysisPicker from "../components/common/AnalysisPicker.jsx";
import { Badge, SeverityBadge } from "../components/common/Badges.jsx";

import InspectionWorkspace from "../components/forensic/InspectionWorkspace.jsx";
import { SEV_COLOR } from "../components/forensic/BoundingBox.jsx";

import { formatDate } from "../utils/imageUtils.js";

/* ============================================================
   1. CONSTANTS
============================================================ */

const SEVERITIES = ["High", "Medium", "Low"];

const AWS_FACE_FILTER = "aws-face-detection";

const FINDING_FILTERS = {
  all: "All finding types",
  [AWS_FACE_FILTER]: "AWS Rekognition face detections",
};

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

function formatFindingType(type) {
  if (!type) return "Uncategorized";

  return String(type)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeSeverity(severity) {
  const value = String(severity || "").toLowerCase();

  if (value === "high") return "High";
  if (value === "medium") return "Medium";
  if (value === "low") return "Low";

  return "Unknown";
}

function getFindingNumber(value) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return null;
  }

  return value;
}

function getConfidenceLabel(value) {
  const confidence = getFindingNumber(value);

  if (
    confidence === null ||
    confidence < 0 ||
    confidence > 100
  ) {
    return "—";
  }

  return `${confidence.toFixed(1)}%`;
}

function getEntryFindings(entry) {
  return Array.isArray(entry?.findings)
    ? entry.findings.filter(isObject)
    : [];
}

function getEntryImage(entry, resolveImage) {
  const result = resolveImage?.(entry);

  return result?.src || null;
}

function getSeverityColor(severity) {
  const normalized = normalizeSeverity(severity);

  return (
    SEV_COLOR?.[severity] ||
    SEV_COLOR?.[normalized] ||
    "var(--line-strong)"
  );
}

/* ============================================================
   3. AWS REKOGNITION HELPERS
============================================================ */

/**
 * AWS Rekognition face-detection information is stored
 * separately under entry.faceDetection.
 *
 * Face detection is not manipulation detection.
 * These records are therefore not converted into CoCoGlide
 * findings or sent to the selected-region examination flow.
 */

function getFaceDetection(entry) {
  return isObject(entry?.faceDetection)
    ? entry.faceDetection
    : null;
}

function getDetectedFaces(entry) {
  const faces = getFaceDetection(entry)?.faces;

  return Array.isArray(faces)
    ? faces.filter(isObject)
    : [];
}

function getFaceCount(entry) {
  const detection = getFaceDetection(entry);

  if (!detection) return 0;

  const count = detection.count;

  if (
    typeof count === "number" &&
    Number.isFinite(count) &&
    count >= 0
  ) {
    return count;
  }

  return getDetectedFaces(entry).length;
}

function getFaceDetector(entry) {
  const detector = getFaceDetection(entry)?.detector;

  return typeof detector === "string" && detector.trim()
    ? detector.trim()
    : "AWS Rekognition";
}

function getFaceConfidence(face) {
  const candidates = [
    face?.confidence,
    face?.detection_confidence,
    face?.detectionConfidence,
  ];

  for (const value of candidates) {
    if (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 100
    ) {
      return value;
    }
  }

  return null;
}

function getFacePose(face) {
  const pose = face?.pose;

  if (!isObject(pose)) return null;

  const yaw = getFindingNumber(pose.yaw);
  const pitch = getFindingNumber(pose.pitch);
  const roll = getFindingNumber(pose.roll);

  if (yaw === null && pitch === null && roll === null) {
    return null;
  }

  return { yaw, pitch, roll };
}

function getFaceQuality(face) {
  const quality = face?.quality;

  if (!isObject(quality)) return null;

  const brightness = getFindingNumber(quality.brightness);
  const sharpness = getFindingNumber(quality.sharpness);

  if (brightness === null && sharpness === null) {
    return null;
  }

  return { brightness, sharpness };
}

function getFaceBox(face) {
  return (
    face?.normalized_box ||
    face?.bounding_box ||
    face?.boundingBox ||
    face?.box ||
    null
  );
}

function getFaceDetectionStatus(entry) {
  const detection = getFaceDetection(entry);

  if (!detection) return "Unavailable";

  const status = String(detection.status || "").toLowerCase();

  if (["error", "failed", "unavailable"].includes(status)) {
    return "Error";
  }

  if (
    ["success", "completed", "complete"].includes(status) ||
    typeof detection.count === "number" ||
    Array.isArray(detection.faces)
  ) {
    return "Completed";
  }

  return "Available";
}

function getFaceDetectionSummary(entry) {
  const detection = getFaceDetection(entry);

  if (!detection) return null;

  return {
    count: getFaceCount(entry),
    detector: getFaceDetector(entry),
    status: getFaceDetectionStatus(entry),
    faces: getDetectedFaces(entry),
    message:
      typeof detection.message === "string"
        ? detection.message
        : "",
  };
}

function getFaceSearchText(face, index) {
  const pose = getFacePose(face);
  const quality = getFaceQuality(face);
  const box = getFaceBox(face);

  return [
    `face ${index + 1}`,
    face?.confidence,
    face?.detection_confidence,
    face?.detectionConfidence,
    pose?.yaw,
    pose?.pitch,
    pose?.roll,
    quality?.brightness,
    quality?.sharpness,
    box?.left,
    box?.top,
    box?.width,
    box?.height,
    box?.x,
    box?.y,
    box?.w,
    box?.h,
  ];
}

/* ============================================================
   4. CATALOGUE ROW BUILDERS
============================================================ */

function buildLocalizationRows(analyses) {
  return analyses.flatMap((entry) =>
    getEntryFindings(entry).map((finding, index) => ({
      id: `${entry.id}-localization-${finding.id ?? index}`,
      entry,
      kind: "localization",
      finding,
      findingId: finding.id ?? `finding-${index}`,
      number: index + 1,
      type: finding.type || "uncategorized",
      severity: normalizeSeverity(finding.severity),
      confidence: getFindingNumber(finding.confidence),
    }))
  );
}

function buildAwsFaceRows(analyses) {
  return analyses.flatMap((entry) => {
    const detection = getFaceDetectionSummary(entry);

    if (!detection) return [];

    // Show one row per returned face.
    if (detection.faces.length > 0) {
      return detection.faces.map((face, index) => ({
        id: `${entry.id}-aws-face-${index + 1}`,
        entry,
        kind: "aws-face",
        face,
        number: index + 1,
        type: AWS_FACE_FILTER,
        severity: "Unknown",
        confidence: getFaceConfidence(face),
      }));
    }

    // Preserve the aggregate detection result even when
    // individual face metadata was not returned.
    if (detection.count > 0 || detection.status === "Error") {
      return [{
        id: `${entry.id}-aws-face-summary`,
        entry,
        kind: "aws-face-summary",
        detection,
        number: 0,
        type: AWS_FACE_FILTER,
        severity: "Unknown",
        confidence: null,
      }];
    }

    return [];
  });
}

/* ============================================================
   5. SEARCH HELPERS
============================================================ */

function getLocalizationSearchText(row) {
  const { finding, entry } = row;

  return [
    finding?.title,
    finding?.description,
    finding?.detail,
    finding?.type,
    finding?.severity,
    finding?.priority,
    entry?.fileName,
    entry?.category,
  ]
    .filter(
      (value) =>
        value !== null &&
        value !== undefined
    )
    .join(" ")
    .toLowerCase();
}

function getAwsSearchText(row) {
  if (row.kind === "aws-face-summary") {
    return [
      row.detection?.detector,
      row.detection?.status,
      row.detection?.message,
      row.detection?.count,
      row.entry?.fileName,
    ]
      .filter((value) => value !== null && value !== undefined)
      .join(" ")
      .toLowerCase();
  }

  return [
    getFaceDetector(row.entry),
    row.entry?.fileName,
    ...getFaceSearchText(row.face, row.number - 1),
  ]
    .filter((value) => value !== null && value !== undefined)
    .join(" ")
    .toLowerCase();
}

/* ============================================================
   6. AWS FACE DETAILS
============================================================ */

function FaceDetails({ face }) {
  const confidence = getFaceConfidence(face);
  const pose = getFacePose(face);
  const quality = getFaceQuality(face);
  const box = getFaceBox(face);

  const hasPose = Boolean(pose);
  const hasQuality = Boolean(quality);
  const hasBox = isObject(box);

  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-mute">
      {confidence !== null && (
        <span>
          Confidence:{" "}
          <strong className="font-mono text-ink">
            {confidence.toFixed(1)}%
          </strong>
        </span>
      )}

      {hasPose && (
        <span>
          Pose:{" "}
          <strong className="font-mono text-ink">
            {[
              pose.yaw !== null ? `Y ${pose.yaw.toFixed(1)}°` : null,
              pose.pitch !== null ? `P ${pose.pitch.toFixed(1)}°` : null,
              pose.roll !== null ? `R ${pose.roll.toFixed(1)}°` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </strong>
        </span>
      )}

      {hasQuality && (
        <span>
          Quality:{" "}
          <strong className="font-mono text-ink">
            {[
              quality.brightness !== null
                ? `Brightness ${quality.brightness.toFixed(1)}`
                : null,
              quality.sharpness !== null
                ? `Sharpness ${quality.sharpness.toFixed(1)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </strong>
        </span>
      )}

      {hasBox && (
        <span>
          Bounding box available
        </span>
      )}
    </div>
  );
}

/* ============================================================
   7. FINDING ROW
============================================================ */

function FindingRow({
  row,
  resolveImage,
  onInspect,
  onOpenAnalysis,
}) {
  const { entry } = row;
  const src = getEntryImage(entry, resolveImage);

  const isLocalization = row.kind === "localization";
  const isAwsFace = row.kind === "aws-face";
  const isAwsSummary = row.kind === "aws-face-summary";

  const title = isLocalization
    ? row.finding?.title || "Untitled finding"
    : isAwsFace
      ? `Detected face ${row.number}`
      : "AWS face-detection result";

  const description = isLocalization
    ? row.finding?.description || "No description available"
    : isAwsFace
      ? "Face detected by AWS Rekognition"
      : row.detection?.message ||
        `${row.detection?.count || 0} face(s) detected`;

  const severityColor = isLocalization
    ? getSeverityColor(row.finding?.severity)
    : "var(--accent)";

  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-2/60 sm:px-4">

      {/* Row indicator */}

      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold"
        style={{
          background: isLocalization
            ? severityColor
            : "var(--surface-3)",
          color: isLocalization
            ? "#000"
            : "var(--ink)",
        }}
        aria-label={
          isLocalization
            ? `Finding ${row.number}`
            : `AWS face record ${row.number || "summary"}`
        }
      >
        {isLocalization ? row.number : <ScanFace size={15} />}
      </span>

      {/* Finding information */}

      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold">
            {title}
          </p>

          {isLocalization ? (
            <SeverityBadge severity={row.finding?.severity} />
          ) : (
            <Badge tone="neutral">
              AWS Rekognition
            </Badge>
          )}
        </div>

        <p className="truncate text-xs text-mute">
          {description}
        </p>

        <p className="mt-1 text-[10px] text-mute">
          {isLocalization
            ? formatFindingType(row.finding?.type)
            : "Face detection · Not a manipulation verdict"}
        </p>

        {isAwsFace && (
          <FaceDetails face={row.face} />
        )}

        {isAwsSummary && (
          <p className="mt-1 text-[11px] text-mute">
            Detector: {row.detection?.detector || "AWS Rekognition"}
            {" · "}
            Status: {row.detection?.status || "Available"}
          </p>
        )}
      </div>

      {/* Source image */}

      <div className="flex min-w-0 basis-44 items-center gap-2">
        <span className="flex h-8 w-11 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-3">
          {src ? (
            <img
              src={src}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon
              size={15}
              className="text-mute"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="min-w-0 text-xs">
          <span className="block truncate">
            {entry.fileName || "Uploaded image"}
          </span>

          <span className="mt-1 flex items-center gap-1 truncate text-mute">
            <CalendarDays
              size={11}
              className="shrink-0"
              aria-hidden="true"
            />

            {entry.createdAt
              ? formatDate(entry.createdAt)
              : "Date unavailable"}
          </span>
        </span>
      </div>

      {/* Confidence */}

      <span
        className="w-16 text-right font-mono text-xs tabular-nums text-mute"
        title={
          isLocalization
            ? "Finding confidence"
            : "AWS face-detection confidence"
        }
      >
        {getConfidenceLabel(row.confidence)}
      </span>

      {/* Action */}

      {isLocalization ? (
        <Button
          size="sm"
          variant="outline"
          icon={Microscope}
          onClick={() => onInspect(entry, row.findingId)}
        >
          Inspect
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          icon={ExternalLink}
          onClick={() => onOpenAnalysis(entry)}
        >
          Open analysis
        </Button>
      )}
    </li>
  );
}

/* ============================================================
   8. MAIN FORENSIC FINDINGS PAGE
============================================================ */

export default function ForensicFindings() {
  const {
    history,
    activeAnalysis,
    setActiveId,
    route,
    navigate,
    resolveImage,
  } = useApp();

  const [focus, setFocus] = useState(null);

  const [type, setType] = useState(
    route?.params?.type || "all"
  );

  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");

  const workspaceRef = useRef(null);

  const allAnalyses = Array.isArray(history)
    ? history
    : [];

  /* ----------------------------------------------------------
     Backend analyses only
  ---------------------------------------------------------- */

  const analyses = useMemo(
    () =>
      allAnalyses.filter(
        (entry) => entry?.analysisEngine === "backend"
      ),
    [allAnalyses]
  );

  /* ----------------------------------------------------------
     Synchronize route filters
  ---------------------------------------------------------- */

  useEffect(() => {
    if (route?.path !== "findings") return;

    setType(route?.params?.type || "all");
  }, [route?.path, route?.params?.type]);

  /* ----------------------------------------------------------
     Current analysis
  ---------------------------------------------------------- */

  const analysis = useMemo(() => {
    if (
      activeAnalysis &&
      activeAnalysis.analysisEngine === "backend" &&
      analyses.some((entry) => entry.id === activeAnalysis.id)
    ) {
      return activeAnalysis;
    }

    return analyses[0] || null;
  }, [activeAnalysis, analyses]);

  /* ----------------------------------------------------------
     Build catalogue
  ---------------------------------------------------------- */

  const rows = useMemo(() => {
    const localizationRows = buildLocalizationRows(analyses);
    const awsRows = buildAwsFaceRows(analyses);

    return [
      ...localizationRows,
      ...awsRows,
    ];
  }, [analyses]);

  /* ----------------------------------------------------------
     Dynamic finding types
  ---------------------------------------------------------- */

  const findingTypes = useMemo(() => {
    const types = new Set();

    analyses.forEach((entry) => {
      getEntryFindings(entry).forEach((finding) => {
        if (finding.type) {
          types.add(finding.type);
        }
      });
    });

    return Array.from(types).sort((a, b) =>
      formatFindingType(a).localeCompare(
        formatFindingType(b)
      )
    );
  }, [analyses]);

  /* ----------------------------------------------------------
     Dynamic severity options
  ---------------------------------------------------------- */

  const availableSeverities = useMemo(() => {
    const values = new Set();

    analyses.forEach((entry) => {
      getEntryFindings(entry).forEach((finding) => {
        const normalized = normalizeSeverity(finding.severity);

        if (SEVERITIES.includes(normalized)) {
          values.add(normalized);
        }
      });
    });

    return SEVERITIES.filter((item) => values.has(item));
  }, [analyses]);

  /* ----------------------------------------------------------
     Filter and sort catalogue
  ---------------------------------------------------------- */

  const filteredRows = useMemo(() => {
    const searchQuery = query.trim().toLowerCase();

    return rows
      .filter((row) => {
        // Finding type filter.

        if (type === AWS_FACE_FILTER) {
          if (
            row.kind !== "aws-face" &&
            row.kind !== "aws-face-summary"
          ) {
            return false;
          }
        } else if (type !== "all") {
          if (
            row.kind !== "localization" ||
            row.finding?.type !== type
          ) {
            return false;
          }
        }

        // Severity applies only to localization findings.
        // AWS face detections do not have manipulation severity.

        if (severity !== "all") {
          if (
            row.kind !== "localization" ||
            row.severity !== severity
          ) {
            return false;
          }
        }

        // Search.

        if (searchQuery) {
          const searchableText =
            row.kind === "localization"
              ? getLocalizationSearchText(row)
              : getAwsSearchText(row);

          if (!searchableText.includes(searchQuery)) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        // Keep localization findings first, followed by AWS records.
        if (a.kind === "localization" && b.kind !== "localization") {
          return -1;
        }

        if (a.kind !== "localization" && b.kind === "localization") {
          return 1;
        }

        const confidenceA = a.confidence ?? -1;
        const confidenceB = b.confidence ?? -1;

        return confidenceB - confidenceA;
      });
  }, [rows, type, severity, query]);

  /* ----------------------------------------------------------
     Catalogue counts
  ---------------------------------------------------------- */

  const localizationCount = useMemo(
    () => rows.filter((row) => row.kind === "localization").length,
    [rows]
  );

  const awsFaceCount = useMemo(
    () =>
      analyses.reduce(
        (total, entry) => total + getFaceCount(entry),
        0
      ),
    [analyses]
  );

  /* ----------------------------------------------------------
     Inspect a localization finding
  ---------------------------------------------------------- */

  const inspect = (entry, findingId) => {
    setActiveId(entry.id);

    setFocus({
      findingId,
      nonce: Date.now(),
    });

    workspaceRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  /* ----------------------------------------------------------
     Open the analysis associated with an AWS face
  ---------------------------------------------------------- */

  const openFaceAnalysis = (entry) => {
    setActiveId(entry.id);
    setFocus(null);

    workspaceRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  /* ----------------------------------------------------------
     Clear filters
  ---------------------------------------------------------- */

  const clearFilters = () => {
    setType("all");
    setSeverity("all");
    setQuery("");

    navigate("findings");
  };

  /* ----------------------------------------------------------
     Empty analysis state
  ---------------------------------------------------------- */

  if (!analysis) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Image examination"
          title="Forensic findings"
          description="Review AWS face-detection results and suspicious regions from completed image analyses."
        />

        <Panel className="mx-auto mt-10 max-w-2xl">
          <EmptyState
            icon={Microscope}
            title="Nothing to inspect yet"
            message="Complete an image analysis to view its forensic findings and AWS face-detection results here."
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
      </div>
    );
  }

  /* ----------------------------------------------------------
     Main page
  ---------------------------------------------------------- */

  return (
    <div>
      <PageHeader
        eyebrow="Image examination"
        title="Forensic findings"
        description="Inspect localized suspicious regions and review AWS Rekognition face-detection results across your completed analyses."
        actions={
          <Button
            variant="secondary"
            icon={ScanSearch}
            onClick={() =>
              navigate("new", { open: analysis.id })
            }
          >
            Open full report
          </Button>
        }
      />

      {/* Summary cards */}

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Panel className="flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-3 text-accent">
            <Crosshair size={19} aria-hidden="true" />
          </span>

          <div>
            <p className="font-mono text-xl font-semibold tabular-nums">
              {localizationCount}
            </p>

            <p className="text-xs text-mute">
              CoCoGlide localization findings
            </p>
          </div>
        </Panel>

        <Panel className="flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-3 text-accent">
            <ScanFace size={19} aria-hidden="true" />
          </span>

          <div>
            <p className="font-mono text-xl font-semibold tabular-nums">
              {awsFaceCount}
            </p>

            <p className="text-xs text-mute">
              AWS Rekognition detected faces
            </p>
          </div>
        </Panel>
      </div>

      {/* Selected analysis workspace */}

      <div
        ref={workspaceRef}
        className="scroll-mt-24 space-y-4"
      >
        <AnalysisPicker
          value={analysis.id}
          onChange={(id) => {
            setActiveId(id);
            setFocus(null);
          }}
          label="Analysis under inspection"
        />

        <InspectionWorkspace
          key={`${analysis.id}-${focus?.nonce || 0}`}
          analysis={analysis}
          initialSelectedId={focus?.findingId}
        />
      </div>

      {/* Finding catalogue */}

      <Panel className="mt-8">
        <PanelHeader
          icon={Crosshair}
          title="Finding catalogue"
          subtitle={`${filteredRows.length} displayed record${filteredRows.length === 1 ? "" : "s"} · ${analyses.length} analyses`}
        />

        {/* Catalogue type summary */}

        <div className="flex flex-wrap gap-2 border-b border-line px-3 py-3 sm:px-4">
          <Badge tone="neutral">
            {localizationCount} localization findings
          </Badge>

          <Badge tone="neutral">
            {awsFaceCount} AWS detected faces
          </Badge>
        </div>

        {/* Filters */}

        <div className="grid gap-3 border-b border-line p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]">

          {/* Search */}

          <label className="relative block sm:col-span-2 lg:col-span-1">
            <span className="sr-only">
              Search forensic findings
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
              placeholder="Search findings, AWS face details or file..."
              className="h-10 w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 text-sm outline-none placeholder:text-mute focus:border-accent/60"
            />
          </label>

          {/* Finding type */}

          <select
            aria-label="Filter by finding type"
            value={type}
            onChange={(event) => setType(event.target.value)}
            className="h-10 cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent/60"
          >
            <option value="all">
              All finding types
            </option>

            <option value={AWS_FACE_FILTER}>
              AWS Rekognition face detections
            </option>

            {findingTypes.map((findingType) => (
              <option
                key={findingType}
                value={findingType}
              >
                {formatFindingType(findingType)}
              </option>
            ))}
          </select>

          {/* Severity */}

          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(event) => setSeverity(event.target.value)}
            className="h-10 cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent/60"
          >
            <option value="all">
              All severities
            </option>

            {availableSeverities.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {/* Findings list */}

        {filteredRows.length === 0 ? (
          <EmptyState
            compact
            icon={SearchX}
            title="No findings match"
            message={
              analyses.length === 0
                ? "Complete an image analysis to populate the finding catalogue."
                : "No saved localization findings or AWS face detections match your current search and filters."
            }
            action={
              <Button
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {filteredRows.map((row) => (
              <FindingRow
                key={row.id}
                row={row}
                resolveImage={resolveImage}
                onInspect={inspect}
                onOpenAnalysis={openFaceAnalysis}
              />
            ))}
          </ul>
        )}

        {/* Active type filter */}

        {(type !== "all" || severity !== "all" || query.trim()) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3 text-xs text-mute">
            <span>
              Active filters applied
            </span>

            <button
              type="button"
              onClick={clearFilters}
              className="focus-ring rounded text-accent hover:underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </Panel>

      {/* Interpretation note */}

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface-2/50 p-3 text-xs text-mute">
        <ShieldCheck
          size={15}
          className="mt-0.5 shrink-0 text-accent"
          aria-hidden="true"
        />

        <p>
          AWS Rekognition face detection identifies faces and provides
          face-related attributes. It does not determine whether an image
          is AI-generated or manipulated. CoCoGlide localization findings
          are displayed separately and should be interpreted alongside
          the complete forensic analysis.
        </p>
      </div>
    </div>
  );
}
