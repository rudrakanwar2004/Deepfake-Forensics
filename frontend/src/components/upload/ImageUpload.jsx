import { useRef, useState } from "react";
import clsx from "clsx";
import { UploadCloud, ImagePlus, RefreshCw, Trash2, ScanSearch, AlertCircle, X, Check, FileImage, Info } from "lucide-react";
import { SAMPLES } from "../../data/mockAnalyses.js";
import { ACCEPTED_EXT, MAX_FILE_BYTES, formatBytes, formatMegapixels, prettyType, readImageFile, validateFile } from "../../utils/imageUtils.js";
import Button from "../common/Button.jsx";
import { FileTag, SimTag } from "../common/Badges.jsx";

function Detail({ label, value }) {
  return (
    <div className="panel-inset min-w-0 p-3">
      <p className="hud-label mb-1">{label}</p>
      <p className="truncate font-mono text-sm font-semibold" title={String(value)}>
        {value}
      </p>
    </div>
  );
}

export default function ImageUpload({ value, onChange, onRemove, onAnalyze }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files) => {
    setError(null);
    setNote(null);
    const list = Array.from(files || []);
    if (!list.length) return;
    const file = list[0];
    const problem = validateFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    if (list.length > 1) setNote(`Only the first image (“${file.name}”) was used — one image is analysed at a time.`);
    setBusy(true);
    try {
      const meta = await readImageFile(file);
      onChange({
        kind: "upload",
        src: meta.src,
        fileName: file.name,
        fileType: file.type || `image/${file.name.split(".").pop().toLowerCase()}`,
        fileSize: file.size,
        width: meta.width,
        height: meta.height,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openPicker = () => inputRef.current?.click();

  const pickSample = (s) => {
    setError(null);
    setNote(null);
    onChange({
      kind: "sample",
      sampleId: s.id,
      src: s.image,
      fileName: s.fileName,
      fileType: s.fileType,
      fileSize: s.fileSize,
      width: s.width,
      height: s.height,
    });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose an image to analyse"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="space-y-3">
        {!value ? (
          <div
            className={clsx("border-runner panel-inset relative overflow-hidden transition-all", dragging && "is-active scale-[1.01]")}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              aria-hidden="true"
              style={{
                backgroundImage: "radial-gradient(circle at 50% 0%, var(--glow), transparent 60%), linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)",
                backgroundSize: "100% 100%, 28px 28px, 28px 28px",
              }}
            />
            <button
              type="button"
              onClick={openPicker}
              disabled={busy}
              className="focus-ring relative flex min-h-[320px] w-full flex-col items-center justify-center gap-4 rounded-2xl px-6 py-12 text-center"
              aria-label="Upload image. Drag and drop or press to browse."
            >
              <span className={clsx("relative flex h-20 w-20 items-center justify-center rounded-3xl border bg-surface text-accent transition-all", dragging ? "border-accent shadow-[0_0_40px_-4px_var(--accent)]" : "border-line-strong")}>
                {busy ? <RefreshCw size={34} className="animate-spin" /> : <UploadCloud size={34} className={dragging ? "-translate-y-1" : ""} />}
                <span className="ping-soft absolute inset-0 rounded-3xl border border-accent/40" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-xl font-semibold tracking-tight">{dragging ? "Release to load image" : busy ? "Reading image…" : "Drop an image here to inspect"}</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-mute">
                  Drag &amp; drop, or <span className="font-medium text-accent underline underline-offset-4">browse files</span>. Your image stays in your browser — nothing is uploaded anywhere.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-mute">
                {ACCEPTED_EXT.map((x) => (
                  <span key={x} className="rounded border border-line bg-surface px-2 py-0.5 uppercase">
                    {x}
                  </span>
                ))}
                <span>· max {formatBytes(MAX_FILE_BYTES)}</span>
              </div>
            </button>
          </div>
        ) : (
          <div className="panel-inset fade-up overflow-hidden">
            <div className="relative flex items-center justify-center bg-black p-3" style={{ backgroundImage: "radial-gradient(circle, #0b1220, #02040a)" }}>
              <img src={value.src} alt={`Preview of ${value.fileName}`} className="max-h-[48vh] w-auto max-w-full rounded-md object-contain" />
              <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-cyan-200 backdrop-blur">
                <Check size={11} /> {value.kind === "sample" ? "Sample selected" : "Ready for analysis"}
              </span>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <FileImage size={16} className="shrink-0 text-accent" aria-hidden="true" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold" title={value.fileName}>
                  {value.fileName}
                </p>
                <FileTag>File data</FileTag>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Detail label="Dimensions" value={`${value.width} × ${value.height}`} />
                <Detail label="Resolution" value={formatMegapixels(value.width, value.height)} />
                <Detail label="Type" value={prettyType(value.fileType)} />
                <Detail label="Size" value={formatBytes(value.fileSize)} />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="primary" size="lg" icon={ScanSearch} onClick={onAnalyze}>
                  Analyze Image
                </Button>
                <Button variant="secondary" size="lg" icon={RefreshCw} onClick={openPicker}>
                  Replace image
                </Button>
                <Button variant="ghost" size="lg" icon={Trash2} onClick={onRemove}>
                  Remove
                </Button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="fade-up flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-sm">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-danger" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-danger">Can't use this file</p>
              <p className="mt-0.5 text-mute">{error}</p>
            </div>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss message" className="focus-ring rounded p-1 text-mute hover:text-ink">
              <X size={15} />
            </button>
          </div>
        )}
        {note && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs text-mute" role="status">
            <Info size={14} className="mt-0.5 shrink-0 text-warn" /> {note}
          </div>
        )}
      </div>

      {/* ---------- sample gallery ---------- */}
      <div className="panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <ImagePlus size={16} className="text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Sample gallery</h2>
          <SimTag className="ml-auto">Pre-analysed</SimTag>
        </div>
        <p className="mb-3 text-xs text-mute">No image handy? Pick a bundled sample (fictional / generated imagery) to explore the full workflow.</p>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-2">
          {SAMPLES.map((s) => {
            const active = value?.sampleId === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => pickSample(s)}
                  aria-pressed={active}
                  className={clsx(
                    "focus-ring group relative block w-full overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5",
                    active ? "border-accent shadow-[0_0_24px_-8px_var(--accent)]" : "border-line hover:border-line-strong"
                  )}
                >
                  <img src={s.image} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" aria-hidden="true" />
                  {active && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent">
                      <Check size={12} />
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2">
                    <p className="truncate text-xs font-semibold text-white">{s.label}</p>
                    <p className="truncate text-[10px] text-slate-300">{s.tagline}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
