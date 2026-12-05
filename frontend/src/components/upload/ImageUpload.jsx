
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
  Image as ImageIcon,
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
    <div className="veri-detail-card rounded-xl border border-cyan-300/15 bg-[#0b1b2d]/80 p-3">
      <p className="mb-1 text-[10px] uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p
        className="truncate font-mono text-sm font-semibold text-slate-100"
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
    <div className="veri-upload-component w-full">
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

      {!value ? (
        <div
          className={clsx(
            "veri-dropzone relative flex min-h-[430px] w-full flex-col items-center justify-center overflow-hidden rounded-[19px] px-5 py-14 text-center transition-all duration-300 sm:min-h-[520px]",
            dragging && "veri-dropzone-active",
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
          <style>{`
            .veri-dropzone {
              isolation: isolate;
              background:
                radial-gradient(ellipse at 8% 92%, rgba(0,211,239,.055), transparent 36%),
                radial-gradient(ellipse at 94% 92%, rgba(168,85,247,.065), transparent 38%),
                radial-gradient(ellipse at 50% 0%, rgba(24,105,150,.035), transparent 58%),
                linear-gradient(115deg,#04111f 0%,#080f20 52%,#0d0b20 100%);
              border: 1px solid rgba(35,222,245,.55);
              box-shadow:
                0 0 0 1px rgba(139,92,246,.28),
                0 0 20px rgba(0,220,245,.075),
                0 0 34px rgba(139,92,246,.065),
                inset 0 0 38px rgba(12,190,225,.02);
            }

            .veri-dropzone::before {
              content: "";
              position: absolute;
              inset: 14px;
              z-index: -1;
              border: 1px dashed transparent;
              border-radius: 16px;
              background:
                linear-gradient(135deg,rgba(5,18,32,.18),rgba(12,13,34,.16)) padding-box,
                linear-gradient(105deg,rgba(0,238,255,.62),rgba(90,139,255,.42),rgba(197,103,255,.66)) border-box;
              pointer-events: none;
            }

            .veri-dropzone::after {
              content: "";
              position: absolute;
              left: -9%;
              right: -9%;
              bottom: -132px;
              height: 205px;
              z-index: -1;
              border-radius: 50%;
              border-top: 1px solid rgba(34,225,255,.58);
              background:
                radial-gradient(ellipse at 15% 0%,rgba(0,221,255,.065),transparent 48%),
                radial-gradient(ellipse at 85% 0%,rgba(182,75,255,.075),transparent 50%);
              box-shadow:
                0 -8px 24px rgba(34,211,238,.07),
                0 -25px 55px rgba(168,85,247,.06);
              pointer-events: none;
            }

            .veri-dropzone .veri-wave {
              position: absolute;
              z-index: -1;
              bottom: -42px;
              width: 48%;
              height: 170px;
              opacity: .30;
              pointer-events: none;
              border-radius: 50% 50% 0 0;
              background-image: radial-gradient(circle,rgba(91,225,255,.7) 1px,transparent 1.5px);
              background-size: 8px 8px;
              mask-image: radial-gradient(ellipse at 50% 100%,black 10%,transparent 72%);
            }

            .veri-dropzone .veri-wave-left {
              left: -7%;
              transform: rotate(12deg);
              background-color: rgba(0,218,255,.08);
            }

            .veri-dropzone .veri-wave-right {
              right: -7%;
              transform: rotate(-12deg);
              background-image: radial-gradient(circle,rgba(203,135,255,.75) 1px,transparent 1.5px);
            }

            .veri-dropzone .veri-corner-glow {
              position: absolute;
              z-index: -1;
              width: 220px;
              height: 150px;
              bottom: -85px;
              filter: blur(35px);
              opacity: .13;
              pointer-events: none;
            }

            .veri-dropzone .veri-corner-glow-left {
              left: -45px;
              background: #00dfff;
            }

            .veri-dropzone .veri-corner-glow-right {
              right: -45px;
              background: #a855f7;
            }

            .veri-dropzone-active {
              border-color: #22e8f4;
              box-shadow:
                0 0 25px rgba(34,211,238,.28),
                0 0 55px rgba(168,85,247,.17);
              transform: scale(1.005);
            }

            .veri-upload-grid {
              background-image:
                linear-gradient(rgba(103,232,249,.055) 1px, transparent 1px),
                linear-gradient(90deg, rgba(103,232,249,.055) 1px, transparent 1px);
              background-size: 32px 32px;
              mask-image: radial-gradient(ellipse at center, black 20%, transparent 85%);
            }

            .veri-upload-icon {
              box-shadow:
                0 0 35px rgba(34,211,238,.16),
                0 0 65px rgba(139,92,246,.13),
                inset 0 0 25px rgba(34,211,238,.08);
              transition: transform .3s ease, box-shadow .3s ease;
            }

            .veri-dropzone:hover .veri-upload-icon {
              transform: translateY(-5px);
              box-shadow:
                0 0 45px rgba(34,211,238,.24),
                0 0 75px rgba(139,92,246,.2),
                inset 0 0 25px rgba(34,211,238,.12);
            }

            .veri-upload-heading {
              color: #f2f7ff;
              text-shadow: 0 2px 18px rgba(34,211,238,.08);
            }

            .veri-upload-accent {
              background: linear-gradient(100deg,#21e7f2,#8b9dff 55%,#d18aff);
              -webkit-background-clip: text;
              background-clip: text;
              color: transparent;
            }

            .veri-file-chip {
              border: 1px solid rgba(115,151,196,.24);
              background: rgba(5,13,27,.58);
              color: #b9cce6;
            }

            /* Light theme overrides for the upload and selected-image states. */
            /* Light mode: neutral center with restrained cyan/violet corner accents. */
            .light .veri-upload-component .veri-dropzone {
              background:
                radial-gradient(ellipse at 5% 100%, rgba(0, 190, 220, 0.045), transparent 32%),
                radial-gradient(ellipse at 98% 100%, rgba(139, 92, 246, 0.05), transparent 34%),
                linear-gradient(125deg, #fbfdff 0%, #f8faff 48%, #fcfbff 100%);
              border-color: rgba(10, 140, 168, 0.45);
              box-shadow:
                0 0 0 1px rgba(109, 79, 224, 0.08),
                0 12px 34px rgba(35, 80, 130, 0.07),
                inset 0 0 35px rgba(10, 140, 168, 0.015);
            }
            .light .veri-upload-component .veri-dropzone::before {
              background:
                linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(246, 249, 255, 0.10)) padding-box,
                linear-gradient(105deg, rgba(0, 153, 184, 0.52), rgba(90, 115, 220, 0.40), rgba(157, 91, 220, 0.55)) border-box;
            }
            .light .veri-upload-component .veri-dropzone::after {
              border-top-color: rgba(10, 140, 168, 0.28);
              background:
                radial-gradient(ellipse at 12% 0%, rgba(0, 180, 210, 0.045), transparent 48%),
                radial-gradient(ellipse at 88% 0%, rgba(139, 92, 246, 0.05), transparent 50%);
              box-shadow:
                0 -8px 18px rgba(10, 140, 168, 0.035),
                0 -22px 40px rgba(139, 92, 246, 0.03);
            }
            .light .veri-upload-component .veri-dropzone .veri-wave {
              opacity: 0.22;
            }
            .light .veri-upload-component .veri-dropzone .veri-corner-glow {
              opacity: 0.10;
            }
            .light .veri-upload-component .veri-dropzone .veri-upload-grid {
              background-image:
                linear-gradient(rgba(20,90,140,.055) 1px,transparent 1px),
                linear-gradient(90deg,rgba(20,90,140,.055) 1px,transparent 1px);
            }
            .light .veri-upload-component .veri-upload-heading {
              color: #142742;
              text-shadow: none;
            }
            .light .veri-upload-component .veri-dropzone p {
              color: #586b84 !important;
            }
            .light .veri-upload-component .veri-file-chip {
              background: rgba(255,255,255,.96);
              border-color: rgba(45,78,125,.30);
              color: #263d5c;
              font-weight: 700;
              box-shadow: 0 2px 7px rgba(35,65,105,.055);
            }
            .light .veri-upload-component .veri-dropzone [class*="text-cyan-"],
            .light .veri-upload-component .veri-dropzone [class*="text-violet-"] {
              color: #087f9b;
            }
            .light .veri-upload-component .veri-dropzone-active {
              box-shadow: 0 0 25px rgba(10,140,168,.18),0 0 48px rgba(109,79,224,.12);
            }
            .light .veri-upload-component .veri-selected-card {
              background: linear-gradient(145deg,#ffffff,#f1f6fc) !important;
              border-color: rgba(45,85,135,.18) !important;
              box-shadow: 0 12px 34px rgba(35,65,105,.10) !important;
            }
            .light .veri-upload-component .veri-preview-stage {
              background: linear-gradient(145deg,#edf5fb,#e8eef9) !important;
            }
            .light .veri-upload-component .veri-detail-card {
              background: #f5f8fc !important;
              border-color: rgba(45,85,135,.15) !important;
            }
            .light .veri-upload-component .veri-detail-card p {
              color: #52647d !important;
            }
            .light .veri-upload-component .veri-detail-card p:last-child {
              color: #152743 !important;
            }
            .light .veri-upload-component .veri-file-name {
              color: #152743 !important;
            }
            .light .veri-upload-component .veri-ready-label {
              background: rgba(255,255,255,.92) !important;
              color: #087f9b !important;
              border-color: rgba(10,140,168,.30) !important;
            }
            .light .veri-upload-component .veri-note {
              color: #52647d !important;
            }
            @media (prefers-reduced-motion: reduce) {
              .veri-upload-icon,
              .veri-dropzone {
                transition: none;
              }
              .veri-dropzone-active {
                transform: none;
              }
            }
          `}</style>

          <span className="veri-wave veri-wave-left" aria-hidden="true" />
          <span className="veri-wave veri-wave-right" aria-hidden="true" />
          <span className="veri-corner-glow veri-corner-glow-left" aria-hidden="true" />
          <span className="veri-corner-glow veri-corner-glow-right" aria-hidden="true" />

          <div
            className="veri-upload-grid pointer-events-none absolute inset-0 opacity-60"
            aria-hidden="true"
          />

          <div className="pointer-events-none absolute left-8 top-7 font-mono text-[9px] tracking-[.2em] text-cyan-300/80">
            SECURE EVIDENCE INTAKE
          </div>

          <div className="pointer-events-none absolute right-8 top-7 hidden font-mono text-[9px] tracking-[.16em] text-violet-300/80 sm:block">
            IMAGE AUTHENTICITY SCAN
          </div>

          <button
            type="button"
            onClick={openPicker}
            disabled={busy}
            className="group relative z-[1] flex w-full flex-col items-center justify-center gap-5 rounded-xl px-4 py-8 text-center outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            aria-label="Upload image. Drag and drop or press to browse."
          >
            <span className="veri-upload-icon relative grid h-32 w-40 place-items-center">
              {busy ? (
                <span className="grid h-24 w-24 place-items-center rounded-[28px] border border-cyan-300/40 bg-[#07182b]/95 text-cyan-300">
                  <RefreshCw size={42} className="animate-spin" />
                </span>
              ) : (
                <>
                  <span className="absolute left-1/2 top-1/2 h-28 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/20" />
                  <span className="absolute left-1/2 top-1/2 h-24 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-300/20" />
                  <span className="absolute left-1/2 top-1/2 h-24 w-28 -translate-x-1/2 -translate-y-1/2 rotate-[-8deg] rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-cyan-300/15 to-violet-500/20 shadow-[0_12px_38px_rgba(0,0,0,.25)]" />
                  <span className="absolute left-1/2 top-1/2 grid h-[88px] w-[112px] -translate-x-1/2 -translate-y-1/2 rotate-[5deg] place-items-center rounded-2xl border border-violet-300/50 bg-gradient-to-br from-[#3c8fc9] via-[#5869bd] to-[#8d55c8] text-white shadow-[0_12px_35px_rgba(34,211,238,.2)]">
                    <ImageIcon size={48} strokeWidth={1.35} />
                  </span>
                  <span className="absolute bottom-0 right-1 grid h-12 w-12 place-items-center rounded-full border border-violet-200/70 bg-gradient-to-br from-violet-300 to-violet-500 text-[#07101e] shadow-[0_8px_24px_rgba(139,92,246,.4)]">
                    <UploadCloud size={23} strokeWidth={2.1} />
                  </span>
                  <span className="absolute left-0 top-2 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-cyan-300" />
                  <span className="absolute right-0 top-2 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-violet-300" />
                </>
              )}
            </span>

            <div className="max-w-xl">
              <h2 className="veri-upload-heading text-2xl font-bold tracking-tight sm:text-[29px]">
                {dragging
                  ? "Release to load image"
                  : busy
                    ? "Reading image..."
                    : "Drop an image here to inspect"}
              </h2>

              <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#b5c8e2] sm:text-base">
                Drag and drop, or{" "}
                <span className="veri-upload-accent font-semibold underline underline-offset-4">
                  browse files
                </span>
                . Select an image for examination by VeriSight's forensic pipeline.
              </p>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px]">
              {ACCEPTED_EXT.map((ext) => (
                <span
                  key={ext}
                  className="veri-file-chip rounded-md px-3 py-2 uppercase"
                >
                  {ext}
                </span>
              ))}

              <span className="px-1 text-[#9bb0cc]">
                · Max {formatBytes(MAX_FILE_BYTES)}
              </span>
            </div>
          </button>

          <div className="pointer-events-none absolute bottom-6 left-8 font-mono text-[8px] tracking-[.14em] text-cyan-200/60">
            VERISIGHT // IMAGE AUTHENTICITY WORKSPACE
          </div>

          <div className="pointer-events-none absolute bottom-6 right-8 hidden font-mono text-[8px] tracking-[.14em] text-violet-200/60 sm:block">
            ENCRYPTED EVIDENCE INTAKE
          </div>
        </div>
      ) : (
        <div className="veri-selected-card overflow-hidden rounded-[19px] border border-cyan-300/30 bg-[#081525] shadow-[0_0_35px_rgba(34,211,238,.09),0_25px_60px_rgba(0,0,0,.3)]">
          <div className="veri-preview-stage relative flex min-h-[300px] items-center justify-center overflow-hidden bg-[#030914] p-5">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,.10),transparent_65%)]" />

            <img
              src={value.src}
              alt={`Preview of ${value.fileName}`}
              className="relative z-[1] max-h-[48vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
            />

            <span className="veri-ready-label absolute left-5 top-5 z-[2] flex items-center gap-2 rounded-md border border-cyan-300/30 bg-[#06111d]/90 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-cyan-200 backdrop-blur">
              <Check size={13} />
              Ready for analysis
            </span>
          </div>

          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <FileImage size={18} className="shrink-0 text-cyan-300" />

              <p
                className="veri-file-name min-w-0 flex-1 truncate text-sm font-semibold text-slate-100"
                title={value.fileName}
              >
                {value.fileName}
              </p>

              <FileTag>Uploaded image</FileTag>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Detail
                label="Dimensions"
                value={`${value.width} × ${value.height}`}
              />

              <Detail
                label="Resolution"
                value={formatMegapixels(value.width, value.height)}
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

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-sm"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0 text-rose-400"
          />

          <div className="min-w-0 flex-1">
            <p className="font-semibold text-rose-300">
              Unable to use this image
            </p>
            <p className="mt-1 text-slate-300">{error}</p>
          </div>

          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss message"
            className="rounded p-1 text-slate-400 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {note && (
        <div
          className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-slate-300"
          role="status"
        >
          <Info
            size={14}
            className="mt-0.5 shrink-0 text-amber-300"
          />
          {note}
        </div>
      )}
    </div>
  );
}
