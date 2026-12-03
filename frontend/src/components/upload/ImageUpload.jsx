
import { useRef, useState } from "react";
import clsx from "clsx";
import {
  UploadCloud,
  RefreshCw,
  Trash2,
  ScanSearch,
  AlertCircle,
  X,
  Check,
  FileImage,
  Info,
} from "lucide-react";

import {
  ACCEPTED_EXT,
  MAX_FILE_BYTES,
  formatBytes,
  formatMegapixels,
  prettyType,
  readImageFile,
  validateFile,
} from "../../utils/imageUtils.js";

import Button from "../common/Button.jsx";
import { FileTag } from "../common/Badges.jsx";


function Detail({ label, value }) {
  return (
    <div className="panel-inset min-w-0 p-3">
      <p className="hud-label mb-1">{label}</p>

      <p
        className="truncate font-mono text-sm font-semibold"
        title={String(value)}
      >
        {value}
      </p>
    </div>
  );
}


export default function ImageUpload({
  value,
  onChange,
  onRemove,
  onAnalyze,
}) {
  const inputRef = useRef(null);

  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files) => {
    setError(null);
    setNote(null);

    const list = Array.from(files || []);

    if (!list.length || busy) return;

    const file = list[0];

    // Validate the selected image.
    const problem = validateFile(file);

    if (problem) {
      setError(problem);
      return;
    }

    if (list.length > 1) {
      setNote(
        `Only the first image (${file.name}) was selected. VeriSight examines one image at a time.`
      );
    }

    setBusy(true);

    try {
      const meta = await readImageFile(file);

      // Preserve the original File object for FastAPI.
      onChange({
        kind: "upload",
        file,
        src: meta.src,
        fileName: file.name,
        fileType:
          file.type ||
          `image/${file.name.split(".").pop().toLowerCase()}`,
        fileSize: file.size,
        width: meta.width,
        height: meta.height,
      });
    } catch (err) {
      setError(
        err.message || "Unable to read the selected image."
      );
    } finally {
      setBusy(false);
    }
  };


  const openPicker = () => {
    if (!busy) {
      inputRef.current?.click();
    }
  };


  const handleRemove = () => {
    setError(null);
    setNote(null);
    onRemove?.();
  };


  const handleAnalyze = () => {
    if (!value?.file || value.kind !== "upload" || busy) {
      setError("Please select a valid image before starting analysis.");
      return;
    }

    onAnalyze?.();
  };


  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">

      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose an image to analyse"
        disabled={busy}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />


      {/* Upload and preview section */}
      <div className="space-y-3">

        {!value ? (

          /* Upload area */
          <div
            className={clsx(
              "border-runner panel-inset relative overflow-hidden transition-all",
              dragging && "is-active scale-[1.01]",
              busy && "pointer-events-none opacity-70"
            )}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                setDragging(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);

              if (!busy) {
                handleFiles(e.dataTransfer.files);
              }
            }}
          >

            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              aria-hidden="true"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 50% 0%, var(--glow), transparent 60%), linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)",
                backgroundSize:
                  "100% 100%, 28px 28px, 28px 28px",
              }}
            />

            <button
              type="button"
              onClick={openPicker}
              disabled={busy}
              className="focus-ring relative flex min-h-[320px] w-full flex-col items-center justify-center gap-4 rounded-2xl px-6 py-12 text-center"
              aria-label="Upload image. Drag and drop or press to browse."
            >

              <span
                className={clsx(
                  "relative flex h-20 w-20 items-center justify-center rounded-3xl border bg-surface text-accent transition-all",
                  dragging
                    ? "border-accent shadow-[0_0_40px_-4px_var(--accent)]"
                    : "border-line-strong"
                )}
              >
                {busy ? (
                  <RefreshCw
                    size={34}
                    className="animate-spin"
                  />
                ) : (
                  <UploadCloud
                    size={34}
                    className={dragging ? "-translate-y-1" : ""}
                  />
                )}

                <span
                  className="ping-soft absolute inset-0 rounded-3xl border border-accent/40"
                  aria-hidden="true"
                />
              </span>


              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {dragging
                    ? "Release to load image"
                    : busy
                      ? "Reading image..."
                      : "Drop an image here to inspect"}
                </h2>

                <p className="mx-auto mt-2 max-w-md text-sm text-mute">
                  Drag and drop, or{" "}
                  <span className="font-medium text-accent underline underline-offset-4">
                    browse files
                  </span>
                  . Select an image for examination by VeriSight's forensic pipeline.
                </p>
              </div>


              <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-mute">
                {ACCEPTED_EXT.map((ext) => (
                  <span
                    key={ext}
                    className="rounded border border-line bg-surface px-2 py-0.5 uppercase"
                  >
                    {ext}
                  </span>
                ))}

                <span>
                  · Max {formatBytes(MAX_FILE_BYTES)}
                </span>
              </div>

            </button>
          </div>

        ) : (

          /* Selected image preview */
          <div className="panel-inset fade-up overflow-hidden">

            <div
              className="relative flex items-center justify-center bg-black p-3"
              style={{
                backgroundImage:
                  "radial-gradient(circle, #0b1220, #02040a)",
              }}
            >
              <img
                src={value.src}
                alt={`Preview of ${value.fileName}`}
                className="max-h-[48vh] w-auto max-w-full rounded-md object-contain"
              />

              <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-cyan-200 backdrop-blur">
                <Check size={11} />
                Ready for analysis
              </span>
            </div>


            <div className="space-y-3 p-4">

              {/* File information */}
              <div className="flex items-center gap-2">
                <FileImage
                  size={16}
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />

                <p
                  className="min-w-0 flex-1 truncate text-sm font-semibold"
                  title={value.fileName}
                >
                  {value.fileName}
                </p>

                <FileTag>Uploaded image</FileTag>
              </div>


              {/* Image metadata */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

                <Detail
                  label="Dimensions"
                  value={`${value.width} × ${value.height}`}
                />

                <Detail
                  label="Resolution"
                  value={formatMegapixels(
                    value.width,
                    value.height
                  )}
                />

                <Detail
                  label="Type"
                  value={prettyType(value.fileType)}
                />

                <Detail
                  label="Size"
                  value={formatBytes(value.fileSize)}
                />

              </div>


              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">

                <Button
                  variant="primary"
                  size="lg"
                  icon={ScanSearch}
                  onClick={handleAnalyze}
                  disabled={busy || !value.file}
                >
                  Analyze Image
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  icon={RefreshCw}
                  onClick={openPicker}
                  disabled={busy}
                >
                  Replace image
                </Button>

                <Button
                  variant="ghost"
                  size="lg"
                  icon={Trash2}
                  onClick={handleRemove}
                  disabled={busy}
                >
                  Remove
                </Button>

              </div>
            </div>
          </div>
        )}


        {/* File validation error */}
        {error && (
          <div
            role="alert"
            className="fade-up flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-sm"
          >
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0 text-danger"
            />

            <div className="min-w-0 flex-1">
              <p className="font-semibold text-danger">
                Unable to use this image
              </p>

              <p className="mt-0.5 text-mute">
                {error}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss message"
              className="focus-ring rounded p-1 text-mute hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
        )}


        {/* Additional upload information */}
        {note && (
          <div
            className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs text-mute"
            role="status"
          >
            <Info
              size={14}
              className="mt-0.5 shrink-0 text-warn"
            />

            {note}
          </div>
        )}

      </div>


      {/* Forensic pipeline information */}
      <div className="panel flex flex-col p-4">

        <div className="mb-4 flex items-center gap-2">
          <ScanSearch
            size={16}
            className="text-accent"
            aria-hidden="true"
          />

          <h2 className="text-sm font-semibold">
            Forensic examination
          </h2>

          <span className="ml-auto rounded-md border border-accent/30 bg-accent/10 px-2 py-1 font-mono text-[10px] text-accent">
            PIPELINE
          </span>
        </div>


        <p className="mb-4 text-xs leading-relaxed text-mute">
          Your uploaded image will be examined through VeriSight's
          multi-stage forensic pipeline.
        </p>


        <div className="space-y-3">

          {[
            {
              number: "01",
              title: "Visual Examination",
              model: "Gemma 4 E2B",
            },
            {
              number: "02",
              title: "AI Classification",
              model: "CIFAKE + StyleGAN",
            },
            {
              number: "03",
              title: "Manipulation Inspection",
              model: "CoCoGlide",
            },
            {
              number: "04",
              title: "Facial Region Analysis",
              model: "CelebAMask-HQ",
            },
            {
              number: "05",
              title: "Context Verification",
              model: "Using Crawling and Reverse Image Search",
            },
            {
              number: "06",
              title: "Final Report",
              model: "Gemma 4 E2B",
            },
          ].map((stage) => (
            <div
              key={stage.number}
              className="flex items-center gap-3 rounded-lg border border-line p-3"
            >
              <span className="font-mono text-xs font-semibold text-accent">
                {stage.number}
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-ink">
                  {stage.title}
                </p>

                <p className="mt-1 text-[10px] text-mute">
                  {stage.model}
                </p>
              </div>
            </div>
          ))}

        </div>


        <div className="mt-auto border-t border-line pt-4">
          <div className="flex items-start gap-2">
            <Info
              size={14}
              className="mt-0.5 shrink-0 text-accent"
            />

            <p className="text-[11px] leading-relaxed text-mute">
              Images are processed by your configured local
              FastAPI backend when you start an examination.
              Model-generated findings are indicative and
              should not be treated as definitive proof.
            </p>
          </div>
        </div>

      </div>

    </div>
  );
}
