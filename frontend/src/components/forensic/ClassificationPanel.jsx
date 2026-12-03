
import {
  Ruler,
  Gauge,
  FileType2,
  HardDrive,
  Clock,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from "lucide-react";

import FacialRegionPanel from "./FacialRegionPanel.jsx";
import ScoreDashboard from "../scores/ScoreDashboard.jsx";

import {
  formatBytes,
  formatDate,
  formatMegapixels,
  prettyType,
} from "../../utils/imageUtils.js";

import {
  getCombinedClassifierScores,
  isValidBinaryScores,
} from "../../utils/scoreUtils.js";

import { FileTag } from "../common/Badges.jsx";

/* ---------- Helpers ---------- */

function formatCategory(value) {
  if (!value || typeof value !== "string") {
    return "Uncategorized";
  }

  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getScore(result, key) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    return undefined;
  }

  const normalizedKey = key.toLowerCase();

  const matchingKey = Object.keys(result).find(
    (item) => item.toLowerCase() === normalizedKey
  );

  if (!matchingKey) {
    return undefined;
  }

  const value = result[matchingKey];

  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    ? value
    : undefined;
}

function formatScore(value) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? `${value.toFixed(2)}%`
    : "—";
}

function getValidDimensions(analysis) {
  const width = Number(analysis?.width);
  const height = Number(analysis?.height);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return { width, height };
}

function getPrediction(result) {
  const prediction = result?.prediction;

  if (typeof prediction !== "string") {
    return null;
  }

  const normalized = prediction.trim().toUpperCase();

  return ["REAL", "FAKE", "UNCERTAIN"].includes(normalized)
    ? normalized
    : null;
}

function getPredictionLabel(prediction) {
  if (prediction === "REAL") return "Real";
  if (prediction === "FAKE") return "Fake";
  if (prediction === "UNCERTAIN") return "Uncertain";

  return "Unavailable";
}

function getPredictionStyle(prediction) {
  if (prediction === "REAL") {
    return "border-accent/30 bg-accent/10 text-accent";
  }

  if (prediction === "FAKE") {
    return "border-danger/30 bg-danger/10 text-danger";
  }

  return "border-line bg-surface-2 text-mute";
}

/* ---------- Metadata card ---------- */

function MetaCard({ icon: Icon, label, value, tag, sub }) {
  return (
    <div className="panel-inset p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-mute">
          <Icon size={13} aria-hidden="true" />
          {label}
        </span>

        {tag}
      </div>

      <p className="truncate font-mono text-base font-semibold tabular-nums">
        {value}
      </p>

      {sub && (
        <p className="mt-0.5 truncate text-[11px] text-mute">
          {sub}
        </p>
      )}
    </div>
  );
}

/* ---------- Individual classifier card ---------- */

function ClassifierCard({
  title,
  description,
  result,
}) {
  const real = getScore(result, "REAL");
  const fake = getScore(result, "FAKE");

  const prediction = getPrediction(result);

  const hasValidScores = isValidBinaryScores({
    real,
    fake,
  });

  if (!hasValidScores) {
    return (
      <div className="panel-inset space-y-2 p-4">
        <h4 className="text-sm font-semibold">
          {title}
        </h4>

        <p className="text-xs text-mute">
          Complete and valid Real/Fake classifier scores are unavailable.
        </p>
      </div>
    );
  }

  return (
    <div className="panel-inset space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">
            {title}
          </h4>

          <p className="mt-1 text-xs text-mute">
            {description}
          </p>
        </div>

        {prediction && (
          <span
            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${getPredictionStyle(prediction)}`}
          >
            {getPredictionLabel(prediction)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] text-mute">
            Real
          </p>

          <p className="mt-1 font-mono text-xl font-semibold text-accent">
            {formatScore(real)}
          </p>
        </div>

        <div>
          <p className="text-[11px] text-mute">
            Fake
          </p>

          <p className="mt-1 font-mono text-xl font-semibold text-danger">
            {formatScore(fake)}
          </p>
        </div>
      </div>

      <div
        className="flex h-2 overflow-hidden rounded-full bg-surface-3"
        role="img"
        aria-label={`Real score ${real.toFixed(2)} percent, fake score ${fake.toFixed(2)} percent`}
      >
        <div
          className="bg-accent transition-all duration-1000"
          style={{ width: `${real}%` }}
        />

        <div
          className="bg-danger transition-all duration-1000"
          style={{ width: `${fake}%` }}
        />
      </div>

      <p className="text-[10px] text-mute">
        Individual model output scores · Not calibrated probabilities
      </p>
    </div>
  );
}

/* ---------- Model agreement ---------- */

function ModelAgreementCard({ classifiers }) {
  const cifakePrediction = getPrediction(classifiers?.cifake);
  const styleganPrediction = getPrediction(classifiers?.stylegan);

  const aggregate = classifiers?.aggregate;

  const aggregatePrediction =
    getPrediction(aggregate);

  const modelsAgree =
    typeof aggregate?.models_agree === "boolean"
      ? aggregate.models_agree
      : cifakePrediction && styleganPrediction
        ? cifakePrediction === styleganPrediction
        : null;

  const hasPredictions =
    cifakePrediction !== null &&
    styleganPrediction !== null;

  let title = "Model agreement unavailable";
  let description = "The individual model predictions could not be compared.";
  let Icon = HelpCircle;
  let style = "border-line bg-surface-2";

  if (hasPredictions && modelsAgree === true) {
    title = "Models agree";
    description = "Both classifiers produced the same prediction.";
    Icon = CheckCircle2;
    style = "border-accent/30 bg-accent/5";
  } else if (hasPredictions && modelsAgree === false) {
    title = "Models disagree";
    description = "The classifiers produced different predictions. Interpret the result cautiously.";
    Icon = AlertTriangle;
    style = "border-warning/30 bg-warning/5";
  }

  return (
    <div className={`rounded-xl border p-4 ${style}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-mute">
          <Icon size={19} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">
              {title}
            </h4>

            {aggregatePrediction && (
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${getPredictionStyle(aggregatePrediction)}`}
              >
                Aggregate: {getPredictionLabel(aggregatePrediction)}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-mute">
            {description}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-mute">
                CIFAKE
              </p>

              <p className="mt-1 text-sm font-semibold">
                {getPredictionLabel(cifakePrediction)}
              </p>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wider text-mute">
                StyleGAN
              </p>

              <p className="mt-1 text-sm font-semibold">
                {getPredictionLabel(styleganPrediction)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Classification panel ---------- */

export default function ClassificationPanel({ analysis }) {
  if (!analysis || typeof analysis !== "object") {
    return null;
  }

  const category = formatCategory(analysis.category);

  const dimensions = getValidDimensions(analysis);
  const hasDimensions = dimensions !== null;

  const isBackendAnalysis =
    analysis.analysisEngine === "backend";

  const classifiers =
    analysis.classifiers &&
    typeof analysis.classifiers === "object" &&
    !Array.isArray(analysis.classifiers)
      ? analysis.classifiers
      : {};

  /*
   * Calculate combined scores from the two trained classifiers.
   * The backend aggregate prediction and agreement are displayed
   * separately in ModelAgreementCard.
   */
  const combinedScores = isBackendAnalysis
    ? getCombinedClassifierScores(
        classifiers.cifake,
        classifiers.stylegan
      )
    : null;

  return (
    <div className="space-y-5 p-4 sm:p-5">

      {/* OVERALL REAL / FAKE ASSESSMENT */}

      {isBackendAnalysis && (
        <>
          <ScoreDashboard scores={combinedScores} />

          <ModelAgreementCard classifiers={classifiers} />
        </>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">

        <div className="space-y-4">

          {/* IMAGE CATEGORY */}

          <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-accent/5 p-4">
            <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-accent/20 blur-3xl" />

            <div className="relative flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-accent/40 bg-surface text-accent">
                <ImageIcon size={30} aria-hidden="true" />
              </span>

              <div className="min-w-0">
                <p className="hud-label mb-1">
                  Image category
                </p>

                <h3 className="text-lg font-semibold leading-tight">
                  {category}
                </h3>

                <p className="mt-0.5 text-xs text-mute">
                  Image classification result
                </p>
              </div>
            </div>

            <div className="relative mt-4 border-t border-line/60 pt-3">
              <p className="text-xs text-mute">
                Category information from the saved analysis.
              </p>
            </div>
          </div>

          {/* INDIVIDUAL FORENSIC CLASSIFIERS */}

          {isBackendAnalysis && (
            <div className="space-y-3">
              <div>
                <p className="hud-label">
                  Individual model results
                </p>

                <p className="mt-1 text-xs text-mute">
                  Separate Real and Fake scores from each trained classifier.
                </p>
              </div>

              <ClassifierCard
                title="CIFAKE Classifier"
                description="Real vs AI-generated image classification"
                result={classifiers.cifake}
              />

              <ClassifierCard
                title="StyleGAN Classifier"
                description="Real vs StyleGAN-generated image classification"
                result={classifiers.stylegan}
              />
            </div>
          )}

          {/* FACIAL REGION ANALYSIS */}

          {isBackendAnalysis && (
            <FacialRegionPanel
              facialRegions={analysis.facialRegions}
              people={analysis.people}
              identity={analysis.identity}
              faceDetection={analysis.faceDetection}
            />
          )}
        </div>

        {/* IMAGE METADATA */}

        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-mute">
            <span className="hud-label">
              Image metadata
            </span>

            <FileTag />
            <span>File information</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <MetaCard
              icon={Ruler}
              label="Dimensions"
              value={
                hasDimensions
                  ? `${dimensions.width} × ${dimensions.height}`
                  : "Unavailable"
              }
              sub="pixels"
              tag={<FileTag />}
            />

            <MetaCard
              icon={Gauge}
              label="Resolution"
              value={
                hasDimensions
                  ? formatMegapixels(
                      dimensions.width,
                      dimensions.height
                    )
                  : "Unavailable"
              }
              sub={
                hasDimensions
                  ? `Aspect ${(dimensions.width / dimensions.height).toFixed(2)}:1`
                  : undefined
              }
              tag={<FileTag />}
            />

            <MetaCard
              icon={FileType2}
              label="File type"
              value={prettyType(analysis.fileType)}
              sub={analysis.fileType || "Not available"}
              tag={<FileTag />}
            />

            <MetaCard
              icon={HardDrive}
              label="File size"
              value={formatBytes(analysis.fileSize)}
              sub={analysis.fileName || "Image file"}
              tag={<FileTag />}
            />

            <div className="sm:col-span-2">
              <MetaCard
                icon={Clock}
                label="Analysis timestamp"
                value={formatDate(analysis.createdAt)}
                sub="Saved examination record"
                tag={<FileTag />}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
