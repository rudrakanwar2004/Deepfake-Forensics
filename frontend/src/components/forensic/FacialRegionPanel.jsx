
import { useMemo, useState } from "react";
import {
  ScanFace,
  ChevronDown,
  ChevronUp,
  UserCheck,
} from "lucide-react";

/* ============================================================
   1. REGION LABELS
============================================================ */

const REGION_LABELS = {
  cloth: "Clothing",
  ear_r: "Right Ear",
  eye_g: "Eyeglasses",
  hair: "Hair",
  hat: "Hat",
  l_brow: "Left Eyebrow",
  l_ear: "Left Ear",
  l_eye: "Left Eye",
  l_lip: "Lower Lip",
  mouth: "Mouth",
  neck: "Neck",
  neck_l: "Neck Area",
  nose: "Nose",
  r_brow: "Right Eyebrow",
  r_ear: "Right Ear",
  r_eye: "Right Eye",
  skin: "Skin",
  u_lip: "Upper Lip",
};

/* ============================================================
   2. FORMATTERS
============================================================ */

function formatPercentage(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    ? `${value.toFixed(2)}%`
    : "—";
}

function formatMetric(value, decimals = 1) {
  const num = Number(value);

  return Number.isFinite(num)
    ? num.toFixed(decimals)
    : "—";
}

function formatAngle(value) {
  const num = Number(value);

  return Number.isFinite(num)
    ? `${num.toFixed(0)}°`
    : "—";
}

function getConfidence(value) {
  const num = Number(value);

  if (
    !Number.isFinite(num) ||
    num < 0 ||
    num > 100
  ) {
    return null;
  }

  return num;
}

function formatRegionLabel(key) {
  return (
    REGION_LABELS[key] ||
    key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
  );
}

/* ============================================================
   3. FACIAL REGION NORMALIZATION
============================================================ */

function normalizeRegion(key, data) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    return null;
  }

  const rawPercentage = Number(data.pixel_percentage);

  const percentage =
    Number.isFinite(rawPercentage) &&
    rawPercentage >= 0
      ? Math.min(100, rawPercentage)
      : null;

  return {
    key,
    label: formatRegionLabel(key),
    detected: data.detected === true,
    percentage,
  };
}

/* ============================================================
   4. FACE DATA NORMALIZATION
============================================================ */

function getRawFaces(people, identity, faceDetection) {
  if (Array.isArray(people) && people.length > 0) {
    return people;
  }

  if (
    Array.isArray(identity?.people) &&
    identity.people.length > 0
  ) {
    return identity.people;
  }

  const detection =
    faceDetection ||
    identity?.faceDetection ||
    identity?.face_detection;

  if (Array.isArray(detection?.people)) {
    return detection.people;
  }

  if (Array.isArray(detection?.faces)) {
    return detection.faces;
  }

  return [];
}

function getBoundingBox(person) {
  const box =
    person.boundingBox ||
    person.bounding_box ||
    person.box ||
    null;

  if (!box || typeof box !== "object") {
    return null;
  }

  const x = Number(box.x);
  const y = Number(box.y);

  const width = Number(
    box.width ?? box.w
  );

  const height = Number(
    box.height ?? box.h
  );

  if (
    ![x, y, width, height].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return {
    x,
    y,
    width,
    height,
  };
}

function extractFaces(people, identity, faceDetection) {
  const rawList = getRawFaces(
    people,
    identity,
    faceDetection
  );

  return rawList
    .filter(
      (person) =>
        person &&
        typeof person === "object" &&
        !Array.isArray(person)
    )
    .map((person, index) => {
      const awsAnalysis = person.aws_analysis || {};

      // Support both the original backend format and
      // the camelCase format produced by analysisAdapter.js.
      const pose =
        person.pose ||
        awsAnalysis.pose ||
        {};

      const quality =
        person.quality ||
        awsAnalysis.quality ||
        {};

      const confidence = getConfidence(
        person.confidence
      );

      const landmarks =
        person.landmarks ||
        awsAnalysis.landmarks;

      const boundingBox = getBoundingBox(person);

      const hasAwsAnalysis = Boolean(
        person.hasAwsAnalysis ||
        person.aws_analysis ||
        person.pose ||
        person.quality
      );

      return {
        id:
          person.personId ||
          person.person_id ||
          `person_${index + 1}`,

        label:
          person.personLabel ||
          person.person_label ||
          `Person ${index + 1}`,

        position:
          person.relativePosition ||
          person.relative_position ||
          null,

        confidence,

        hasAwsAnalysis,

        boundingBox,

        pose: {
          pitch: pose.Pitch ?? pose.pitch,
          roll: pose.Roll ?? pose.roll,
          yaw: pose.Yaw ?? pose.yaw,
        },

        quality: {
          brightness:
            quality.Brightness ??
            quality.brightness,

          sharpness:
            quality.Sharpness ??
            quality.sharpness,
        },

        landmarksCount: Array.isArray(landmarks)
          ? landmarks.length
          : null,
      };
    });
}

/* ============================================================
   5. FACE CARD
============================================================ */

function FaceCard({ face }) {
  return (
    <div
      className="rounded-lg border border-line bg-surface-2 p-3 transition-colors hover:border-accent/40"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium">
          {face.label}

          {face.position && (
            <span className="ml-1.5 font-normal text-mute">
              ({face.position})
            </span>
          )}
        </p>

        {face.confidence !== null && (
          <span className="shrink-0 font-mono text-xs font-semibold text-accent">
            {formatPercentage(face.confidence)}
          </span>
        )}
      </div>

      {face.boundingBox && (
        <p className="mt-1 text-[10px] text-mute">
          Face region: {Math.round(face.boundingBox.width)} ×{" "}
          {Math.round(face.boundingBox.height)} pixels
        </p>
      )}

      {face.hasAwsAnalysis ? (
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-line/60 pt-2 text-[11px]">
          <div className="flex justify-between gap-2">
            <span className="text-mute">Sharpness</span>

            <span className="font-mono">
              {formatMetric(face.quality.sharpness)}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-mute">Brightness</span>

            <span className="font-mono">
              {formatMetric(face.quality.brightness)}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-mute">Yaw / Pitch</span>

            <span className="font-mono">
              {formatAngle(face.pose.yaw)} /{" "}
              {formatAngle(face.pose.pitch)}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-mute">Roll</span>

            <span className="font-mono">
              {formatAngle(face.pose.roll)}
            </span>
          </div>

          {face.landmarksCount !== null && (
            <div className="col-span-2 flex justify-between border-t border-line/60 pt-1">
              <span className="text-mute">Landmarks</span>

              <span className="font-mono">
                {face.landmarksCount} points
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-mute">
          Face detection result available. AWS attributes are unavailable.
        </p>
      )}
    </div>
  );
}

/* ============================================================
   6. FACIAL REGION PANEL
============================================================ */

export default function FacialRegionPanel({
  facialRegions,
  people,
  identity,
  faceDetection,
}) {
  const [expanded, setExpanded] = useState(false);

  const regions = useMemo(() => {
    if (
      !facialRegions ||
      typeof facialRegions !== "object" ||
      Array.isArray(facialRegions)
    ) {
      return [];
    }

    return Object.entries(facialRegions)
      .map(([key, data]) => normalizeRegion(key, data))
      .filter(Boolean)
      .sort(
        (a, b) =>
          (b.percentage ?? -1) -
          (a.percentage ?? -1)
      );
  }, [facialRegions]);

  const detectedRegions = useMemo(
    () =>
      regions.filter(
        (region) => region.detected
      ),
    [regions]
  );

  const faces = useMemo(
    () =>
      extractFaces(
        people,
        identity,
        faceDetection
      ),
    [people, identity, faceDetection]
  );

  const hasDetectedRegions =
    detectedRegions.length > 0;

  const hasFaces = faces.length > 0;

  if (regions.length === 0 && !hasFaces) {
    return (
      <section
        className="panel-inset p-4"
        aria-label="Facial region analysis"
      >
        <div className="flex items-center gap-2">
          <ScanFace
            size={18}
            className="text-accent"
            aria-hidden="true"
          />

          <h3 className="text-sm font-semibold">
            Facial Region Analysis
          </h3>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-mute">
          Facial segmentation and face detection results are unavailable for this image.
        </p>
      </section>
    );
  }

  return (
    <section
      className="panel-inset space-y-4 p-4"
      aria-label="Facial region analysis"
    >
      {/* Header */}

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <ScanFace
            size={18}
            className="shrink-0 text-accent"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <h3 className="text-sm font-semibold">
              Facial Region Analysis
            </h3>

            <p className="text-xs text-mute">
              Facial segmentation and face detection
            </p>
          </div>
        </div>

        {regions.length > 0 && (
          <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-mute">
            {detectedRegions.length}/{regions.length} detected
          </span>
        )}
      </div>

      {/* Face detection summary */}

      {hasFaces && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <UserCheck
                size={14}
                className="text-accent"
                aria-hidden="true"
              />

              <span>Detected Faces</span>
            </div>

            <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-mute">
              {faces.length}{" "}
              {faces.length === 1 ? "face" : "faces"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {faces.map((face) => (
              <FaceCard
                key={face.id}
                face={face}
              />
            ))}
          </div>

          <p className="text-[10px] text-mute">
            Face detection attributes are provided by the configured detection pipeline.
          </p>
        </div>
      )}

      {/* Segmentation summary */}

      {regions.length > 0 && (
        <>
          {hasDetectedRegions ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {detectedRegions
                .filter(
                  (region) =>
                    region.percentage !== null
                )
                .slice(0, 6)
                .map((region) => (
                  <div
                    key={region.key}
                    className="rounded-lg border border-line bg-surface-2 p-3 transition-colors hover:border-accent/40"
                  >
                    <p className="truncate text-xs font-medium">
                      {region.label}
                    </p>

                    <p className="mt-1 font-mono text-lg font-semibold text-accent">
                      {formatPercentage(region.percentage)}
                    </p>

                    <p className="text-[10px] text-mute">
                      Pixel area
                    </p>
                  </div>
                ))}
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-surface-2 p-3">
              <p className="text-xs text-mute">
                No facial regions were marked as detected by the segmentation output.
              </p>
            </div>
          )}

          {/* Expand / collapse */}

          <button
            type="button"
            onClick={() =>
              setExpanded((previous) => !previous)
            }
            aria-expanded={expanded}
            aria-controls="facial-region-list"
            className="focus-ring flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2 text-xs text-mute transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {expanded ? (
              <>
                Show less
                <ChevronUp
                  size={14}
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                View all facial regions
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                />
              </>
            )}
          </button>

          {/* Complete region list */}

          {expanded && (
            <div
              id="facial-region-list"
              className="space-y-2"
            >
              {regions.map((region) => (
                <div
                  key={region.key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">
                      {region.label}
                    </p>

                    <span
                      className={
                        region.detected
                          ? "text-[10px] font-medium text-accent"
                          : "text-[10px] text-mute"
                      }
                    >
                      {region.detected
                        ? "Detected"
                        : "Not detected"}
                    </span>
                  </div>

                  <span className="shrink-0 font-mono text-xs">
                    {formatPercentage(region.percentage)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Interpretation note */}

      <div className="border-t border-line/60 pt-3">
        <p className="text-[10px] leading-relaxed text-mute">
          Pixel percentages represent the proportion of image area
          assigned to each segmentation class. Face confidence,
          pose, and quality metrics reflect face-detection attributes.
          These measurements do not independently indicate image
          manipulation or authenticity.
        </p>
      </div>
    </section>
  );
}
