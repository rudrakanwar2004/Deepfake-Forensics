
import {
  Search,
  Globe,
  ExternalLink,
  Users,
  Image as ImageIcon,
  RefreshCw,
  Loader2,
  AlertCircle,
  Info,
  CheckCircle2,
  ShieldQuestion,
  Tag,
  Link2,
  ScanFace,
  Activity,
  Camera,
} from "lucide-react";

/* ============================================================
   1. HELPERS
============================================================ */

function safeUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value);

    if (!["https:", "http:"].includes(url.protocol)) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function formatDomain(domain, url) {
  if (typeof domain === "string" && domain.trim()) {
    return domain;
  }

  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "External source";
  }
}

function formatScore(score) {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return null;
  }

  return `${Math.round(score * 100)}%`;
}

// AWS Rekognition confidence is already 0–100.
// Other sources may provide normalized 0–1 values.
function formatConfidence(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const percentage = value <= 1 ? value * 100 : value;

  if (percentage < 0 || percentage > 100) return null;

  return `${percentage.toFixed(1)}%`;
}

function formatMetric(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return `${value.toFixed(1)}%`;
}

function getFaceDetection(analysis) {
  return (
    analysis?.faceDetection ||
    analysis?.identity?.faceDetection ||
    analysis?.identity?.face_detection ||
    {}
  );
}

function getPeople(analysis) {
  const identity = analysis?.identity || {};
  const detection = getFaceDetection(analysis);

  if (Array.isArray(identity.people) && identity.people.length) {
    return identity.people;
  }

  if (Array.isArray(detection.people) && detection.people.length) {
    return detection.people;
  }

  if (Array.isArray(detection.faces)) {
    return detection.faces;
  }

  return [];
}

function getFaceCount(analysis) {
  const detection = getFaceDetection(analysis);
  const identity = analysis?.identity || {};

  const count =
    detection.faceCount ??
    detection.face_count ??
    identity.summary?.faceCount ??
    identity.summary?.face_count;

  return Number.isInteger(count)
    ? count
    : getPeople(analysis).length;
}

function getBoundingBox(person) {
  return (
    person?.boundingBox ||
    person?.bounding_box ||
    person?.box ||
    null
  );
}

function getPose(person) {
  return person?.pose || person?.aws_analysis?.pose || null;
}

function getQuality(person) {
  return person?.quality || person?.aws_analysis?.quality || null;
}

function getVisualDescription(person) {
  return (
    person?.visualDescription ||
    person?.visual_description ||
    null
  );
}

function formatPose(pose) {
  if (!pose || typeof pose !== "object") return [];

  return ["Roll", "Yaw", "Pitch"]
    .map((key) => {
      const value = pose[key] ?? pose[key.toLowerCase()];

      if (typeof value !== "number") return null;

      return {
        label: key,
        value: `${value.toFixed(1)}°`,
      };
    })
    .filter(Boolean);
}

/* ============================================================
   2. SMALL UI COMPONENTS
============================================================ */

function SectionHeader({
  icon: Icon,
  title,
  description,
  action,
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-accent">
          <Icon size={17} />
        </span>

        <div className="min-w-0">
          <h4 className="text-sm font-semibold">{title}</h4>

          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-mute">
              {description}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

function EmptyState({ children }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-xs leading-relaxed text-mute">
      {children}
    </div>
  );
}

function MetadataItem({ label, value }) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-2.5">
      <p className="text-[10px] text-mute">{label}</p>
      <p className="mt-1 text-xs font-medium">{value}</p>
    </div>
  );
}

function ExternalLinkItem({
  url,
  title,
  subtitle,
  score,
}) {
  const href = safeUrl(url);

  return (
    <article className="rounded-lg border border-line bg-surface p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h5 className="break-words text-sm font-medium leading-relaxed">
            {title || "Untitled result"}
          </h5>

          {subtitle && (
            <p className="mt-1 break-all text-[11px] text-mute">
              {subtitle}
            </p>
          )}

          {score && (
            <p className="mt-2 text-[10px] text-mute">
              Match score: {score}
            </p>
          )}
        </div>

        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${title || "external result"}`}
            className="shrink-0 rounded text-accent hover:text-accent/80 focus-ring"
          >
            <ExternalLink size={16} />
          </a>
        )}
      </div>
    </article>
  );
}

/* ============================================================
   3. DETECTED PERSON CARD
============================================================ */

function DetectedPersonCard({ person, index }) {
  const label =
    person.personLabel ||
    person.person_label ||
    `Person ${index + 1}`;

  const position =
    person.relativePosition ||
    person.relative_position;

  const box = getBoundingBox(person);

  const confidence = formatConfidence(person.confidence);

  const visualDescription = getVisualDescription(person);

  const pose = formatPose(getPose(person));

  const quality = getQuality(person);

  const brightness = formatMetric(quality?.Brightness);
  const sharpness = formatMetric(quality?.Sharpness);

  const dimensions =
    box &&
    Number.isFinite(box.width) &&
    Number.isFinite(box.height)
      ? `${Math.round(box.width)} × ${Math.round(box.height)} px`
      : null;

  return (
    <article className="rounded-lg border border-line bg-surface p-3">
      {/* Person heading */}

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-accent">
            {index + 1}
          </span>

          <div className="min-w-0">
            <p className="text-sm font-medium">{label}</p>

            {position && (
              <p className="text-[11px] capitalize text-mute">
                {String(position).replaceAll("-", " ")}
              </p>
            )}
          </div>
        </div>

        {confidence && (
          <span className="shrink-0 rounded-full border border-line px-2 py-1 text-[10px] text-mute">
            {confidence} detection
          </span>
        )}
      </div>

      {/* Bounding box metadata */}

      {(dimensions || box) && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <MetadataItem
            label="Face dimensions"
            value={dimensions}
          />

          <MetadataItem
            label="Position"
            value={position || "Available"}
          />
        </div>
      )}

      {/* Pose information */}

      {pose.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 flex items-center gap-1.5">
            <Activity size={12} className="text-accent" />
            <p className="text-[11px] font-medium text-mute">
              Head pose
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {pose.map((item) => (
              <MetadataItem
                key={item.label}
                label={item.label}
                value={item.value}
              />
            ))}
          </div>
        </div>
      )}

      {/* Image quality */}

      {(brightness || sharpness) && (
        <div className="mt-3">
          <div className="mb-2 flex items-center gap-1.5">
            <Camera size={12} className="text-accent" />
            <p className="text-[11px] font-medium text-mute">
              Face image quality
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <MetadataItem
              label="Brightness"
              value={brightness}
            />

            <MetadataItem
              label="Sharpness"
              value={sharpness}
            />
          </div>
        </div>
      )}

      {/* Non-identifying visual description */}

      {visualDescription && (
        <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3">
          <p className="mb-1 text-[11px] font-medium text-accent">
            Visual description
          </p>

          <p className="text-xs leading-relaxed text-mute">
            {visualDescription}
          </p>
        </div>
      )}
    </article>
  );
}

/* ============================================================
   4. FACE DETECTION
============================================================ */

function FaceDetectionPanel({ analysis }) {
  const detection = getFaceDetection(analysis);
  const people = getPeople(analysis);
  const faceCount = getFaceCount(analysis);

  const status = detection.status || "unavailable";

  const detector = detection.detector;

  const dimensions = detection.imageDimensions ||
    detection.image_dimensions;

  return (
    <section className="panel-inset p-4">
      <SectionHeader
        icon={Users}
        title="People and Face Detection"
        description="Non-identifying face detection and visual analysis."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-line px-2.5 py-1 text-xs">
          {faceCount} face{faceCount === 1 ? "" : "s"} detected
        </span>

        <span className="rounded-full border border-line px-2.5 py-1 text-[10px] capitalize text-mute">
          {String(status).replaceAll("_", " ")}
        </span>

        {detector && (
          <span className="rounded-full border border-line px-2.5 py-1 text-[10px] text-mute">
            {detector}
          </span>
        )}
      </div>

      {dimensions?.width && dimensions?.height && (
        <p className="mb-3 text-[11px] text-mute">
          Source image: {dimensions.width} × {dimensions.height} px
        </p>
      )}

      {people.length === 0 ? (
        <EmptyState>
          {faceCount > 0
            ? "Face detections were reported, but individual face records are unavailable."
            : "No individual face records are available for this image."}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {people.map((person, index) => (
            <DetectedPersonCard
              key={
                person.personId ||
                person.person_id ||
                person.faceNumber ||
                person.face_number ||
                index
              }
              person={person}
              index={index}
            />
          ))}
        </div>
      )}

      {detection.message && (
        <p className="mt-3 text-[11px] leading-relaxed text-mute">
          {detection.message}
        </p>
      )}

      {Array.isArray(detection.limitations) &&
        detection.limitations.length > 0 && (
          <div className="mt-3 space-y-1">
            {detection.limitations.map((item, index) => (
              <p
                key={index}
                className="text-[11px] leading-relaxed text-mute"
              >
                • {item}
              </p>
            ))}
          </div>
        )}
    </section>
  );
}

/* ============================================================
   5. IMAGE MATCHES
============================================================ */

function ImageMatchesPanel({
  title,
  description,
  icon: Icon,
  items,
}) {
  const results = Array.isArray(items) ? items : [];

  return (
    <section className="panel-inset p-4">
      <SectionHeader
        icon={Icon}
        title={title}
        description={description}
      />

      {results.length === 0 ? (
        <EmptyState>
          No results were returned in this category.
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {results.map((item, index) => (
            <ExternalLinkItem
              key={`${item.url || "result"}-${index}`}
              url={item.url}
              title={formatDomain(item.domain, item.url)}
              subtitle={item.url}
              score={formatScore(item.score)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ============================================================
   6. MATCHING WEB PAGES
============================================================ */

function MatchingPagesPanel({ pages }) {
  const results = Array.isArray(pages) ? pages : [];

  return (
    <section className="panel-inset p-4">
      <SectionHeader
        icon={Globe}
        title="Matching Web Pages"
        description="Pages where Google Vision found matching image content."
      />

      {results.length === 0 ? (
        <EmptyState>
          No matching web pages were found.
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {results.map((page, index) => (
            <ExternalLinkItem
              key={`${page.url || "page"}-${index}`}
              url={page.url}
              title={
                page.title ||
                formatDomain(page.domain, page.url)
              }
              subtitle={formatDomain(page.domain, page.url)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ============================================================
   7. WEB ENTITIES AND LABELS
============================================================ */

function WebEntitiesPanel({ entities, labels }) {
  const safeEntities = Array.isArray(entities) ? entities : [];
  const safeLabels = Array.isArray(labels) ? labels : [];

  return (
    <section className="panel-inset p-4">
      <SectionHeader
        icon={Tag}
        title="Visual Search Insights"
        description="Entities and labels associated with the image by Google Vision."
      />

      {safeLabels.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-[11px] font-medium text-mute">
            Best guess labels
          </p>

          <div className="flex flex-wrap gap-2">
            {safeLabels.map((label, index) => (
              <span
                key={`${label}-${index}`}
                className="rounded-full border border-line px-2.5 py-1 text-xs"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      )}

      {safeEntities.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-medium text-mute">
            Web entities
          </p>

          <div className="space-y-2">
            {safeEntities.map((entity, index) => (
              <div
                key={`${entity.entity_id || entity.description}-${index}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-line p-3"
              >
                <p className="min-w-0 text-sm">
                  {entity.description || "Unlabelled entity"}
                </p>

                {formatScore(entity.score) && (
                  <span className="shrink-0 text-[11px] text-mute">
                    {formatScore(entity.score)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {safeLabels.length === 0 &&
        safeEntities.length === 0 && (
          <EmptyState>
            No additional visual labels or web entities were returned.
          </EmptyState>
        )}
    </section>
  );
}

/* ============================================================
   8. MAIN CONTEXT PANEL
============================================================ */

export default function ContextPanel({
  analysis,
  contextResult,
  contextLoading = false,
  contextError = "",
  onVerifyContext,
  embedded = false,
}) {
  if (!analysis) return null;

  const result = contextResult || {};
  const summary = result.summary || {};

  const hasResults =
    result.status === "success" &&
    (
      Number(summary.total_sources || 0) > 0 ||
      Number(summary.full_matches || 0) > 0 ||
      Number(summary.partial_matches || 0) > 0 ||
      Number(summary.matching_pages || 0) > 0 ||
      Number(summary.visually_similar_images || 0) > 0 ||
      Number(summary.web_entities || 0) > 0 ||
      Number(summary.best_guess_labels || 0) > 0
    );

  const hasAttempted = Boolean(contextResult);

  return (
    <section
      className={
        embedded
          ? "w-full space-y-4"
          : "space-y-4 rounded-xl border border-line bg-surface-2 p-4 sm:p-5"
      }
    >

      {/* Header */}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
            <Search size={19} />
          </span>

          <div className="min-w-0">
            <p className="hud-label mb-1">External evidence</p>

            <h3 className="text-base font-semibold">
              Image Context Verification
            </h3>

            <p className="mt-1 text-xs leading-relaxed text-mute">
              Search the web for matching images, related pages
              and visual context using Google Cloud Vision.
            </p>
          </div>
        </div>

        {result.cached && (
          <span className="rounded-full border border-line px-2.5 py-1 text-[10px] text-mute">
            Cached result
          </span>
        )}
      </div>

      {/* Verification controls */}

      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold">
              Google Cloud Vision Web Detection
            </h4>

            <p className="mt-1 text-xs text-mute">
              {hasAttempted
                ? "Context verification has been requested for this image."
                : "This search is separate from normal forensic analysis."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onVerifyContext?.(false)}
            disabled={contextLoading || !onVerifyContext}
            className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {contextLoading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search size={14} />
                {hasAttempted
                  ? "Run Verification"
                  : "Verify Image Context"}
              </>
            )}
          </button>
        </div>

        {hasAttempted && !contextLoading && (
          <button
            type="button"
            onClick={() => onVerifyContext?.(true)}
            disabled={!onVerifyContext}
            className="mt-3 inline-flex items-center gap-1.5 text-xs text-accent hover:underline disabled:opacity-50"
          >
            <RefreshCw size={12} />
            Force refresh results
          </button>
        )}

        {contextLoading && (
          <div
            className="mt-4 flex items-center gap-2 text-xs text-mute"
            aria-live="polite"
          >
            <Loader2
              size={14}
              className="animate-spin text-accent"
            />
            Searching for matching images and related web pages...
          </div>
        )}

        {contextError && (
          <div
            className="mt-4 flex items-start gap-2 rounded-lg border border-warn/30 bg-warn/5 p-3 text-xs text-warn"
            role="alert"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <p className="leading-relaxed">{contextError}</p>
          </div>
        )}
      </div>


      {/* Face detection */}

      <FaceDetectionPanel analysis={analysis} />

      {/* Identity limitation */}

      <div className="flex items-start gap-2 rounded-lg border border-line p-3">
        <ShieldQuestion
          size={15}
          className="mt-0.5 shrink-0 text-warn"
        />

        <p className="text-xs leading-relaxed text-mute">
          VeriSight detects faces and presents non-identifying
          visual information. Google Vision web matches provide
          whole-image context; they do not establish the identity
          of anyone depicted in the image.
        </p>
      </div>

      {/* Results */}

      {hasResults && (
        <>
          <div className="rounded-lg border border-line bg-surface p-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-success" />

              <h4 className="text-sm font-semibold">
                Context search completed
              </h4>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["Full matches", summary.full_matches],
                ["Partial matches", summary.partial_matches],
                ["Matching pages", summary.matching_pages],
                ["Similar images", summary.visually_similar_images],
                ["Web entities", summary.web_entities],
                ["Best guess labels", summary.best_guess_labels],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg border border-line p-3"
                >
                  <p className="font-mono text-lg font-semibold">
                    {Number(value || 0)}
                  </p>

                  <p className="mt-0.5 text-[10px] text-mute">
                    {label}
                  </p>
                </div>
              ))}
            </div>

            {result.provider && (
              <p className="mt-3 text-[10px] text-mute">
                Provider: {result.provider}
              </p>
            )}
          </div>

          <ImageMatchesPanel
            title="Full Image Matches"
            description="Images that Google Vision identified as full matches."
            icon={ImageIcon}
            items={result.full_matching_images}
          />

          <ImageMatchesPanel
            title="Partial Image Matches"
            description="Images that contain matching portions of the submitted image."
            icon={ImageIcon}
            items={result.partial_matching_images}
          />

          <ImageMatchesPanel
            title="Visually Similar Images"
            description="Images with visual similarity to the submitted image."
            icon={Search}
            items={result.visually_similar_images}
          />

          <MatchingPagesPanel pages={result.matching_pages} />

          <WebEntitiesPanel
            entities={result.web_entities}
            labels={result.best_guess_labels}
          />

          {result.evidence_note && (
            <div className="flex items-start gap-2 rounded-lg border border-line p-3">
              <Info
                size={14}
                className="mt-0.5 shrink-0 text-violet"
              />

              <p className="text-xs leading-relaxed text-mute">
                {result.evidence_note}
              </p>
            </div>
          )}
        </>
      )}

      {/* No results */}

      {hasAttempted &&
        !contextLoading &&
        !contextError &&
        !hasResults && (
          <EmptyState>
            The context search completed, but no matching images,
            pages or visual entities were returned.
          </EmptyState>
        )}

      {/* Initial state */}

      {!hasAttempted && (
        <div className="flex items-start gap-2 rounded-lg border border-dashed border-line p-4">
          <Link2
            size={15}
            className="mt-0.5 shrink-0 text-mute"
          />

          <p className="text-xs leading-relaxed text-mute">
            Select Verify Image Context to search for publicly
            available image matches and related webpages. Results
            are supplementary evidence and do not automatically
            change the AI classification or manipulation scores.
          </p>
        </div>
      )}
    </section>
  );
}
