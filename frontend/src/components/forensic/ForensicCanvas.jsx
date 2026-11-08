import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Maximize,
  Minimize,
  RotateCcw,
  Eye,
  EyeOff,
  Flame,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Upload,
  X,
  Move,
  ScanLine,
} from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";
import { clamp } from "../../utils/imageUtils.js";
import Button from "../common/Button.jsx";
import { SeverityBadge } from "../common/Badges.jsx";
import BoundingBox, { SEV_COLOR } from "./BoundingBox.jsx";

const MIN_Z = 0.6;
const MAX_Z = 8;
const CARD_W = 272;
const CARD_H = 168;

function ToggleButton({ active, onClick, icon: Icon, label, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={label}
      className={clsx(
        "focus-ring flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors disabled:opacity-40",
        active ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-surface-2 text-mute hover:text-ink"
      )}
    >
      <Icon size={14} aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function IconBtn({ onClick, icon: Icon, label, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="focus-ring flex h-8 w-8 items-center justify-center rounded-md text-mute transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-40"
    >
      <Icon size={15} aria-hidden="true" />
    </button>
  );
}

export default function ForensicCanvas({
  src,
  fullRes = true,
  aspect = 1.5,
  naturalWidth = 1200,
  findings,
  selectedId,
  onSelect,
  hoveredId,
  onHover,
  dimmedIds,
  scanOnMount = false,
  onRestoreImage,
  fileName,
}) {
  const { settings } = useApp();
  const wrapRef = useRef(null);
  const viewportRef = useRef(null);
  const coordRef = useRef(null);
  const fileRef = useRef(null);
  const animTimer = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef({ moved: false, panning: false, startX: 0, startY: 0, vx: 0, vy: 0, pinch: 0 });
  const initialised = useRef(false);
  const prevSelected = useRef(selectedId);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [animating, setAnimating] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState(settings.defaultView);
  const [overlays, setOverlays] = useState(settings.showOverlays);
  const [heat, setHeat] = useState(settings.showHeatmap);
  const [isFs, setIsFs] = useState(false);
  const [scanning, setScanning] = useState(scanOnMount);
  const [ar, setAr] = useState(aspect);

  const annotated = mode === "annotated";
  const showBoxes = annotated && overlays;

  // Base ("fit") size of the image inside the viewport
  const bw = Math.max(1, Math.min(size.w, size.h * ar));
  const bh = bw / ar;

  /* ---------- measuring ---------- */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    if (!scanOnMount) return undefined;
    const t = setTimeout(() => setScanning(false), 2000);
    return () => clearTimeout(t);
  }, [scanOnMount]);

  useEffect(() => () => clearTimeout(animTimer.current), []);

  /* ---------- view helpers ---------- */
  const clampView = useCallback(
    (v) => {
      const mx = Math.max(0, (bw * v.z - size.w) / 2) + size.w * 0.25;
      const my = Math.max(0, (bh * v.z - size.h) / 2) + size.h * 0.25;
      return { z: v.z, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
    },
    [bw, bh, size.w, size.h]
  );

  const moveTo = useCallback(
    (next, animate = true) => {
      clearTimeout(animTimer.current);
      if (animate && settings.animations) {
        setAnimating(true);
        animTimer.current = setTimeout(() => setAnimating(false), 480);
      } else setAnimating(false);
      setView(clampView(next));
    },
    [clampView, settings.animations]
  );

  const zoomAt = useCallback(
    (newZ, sx = 0, sy = 0, animate = true) => {
      const v = viewRef.current;
      const z = clamp(newZ, MIN_Z, MAX_Z);
      const px = (sx - v.x) / v.z;
      const py = (sy - v.y) / v.z;
      moveTo({ z, x: sx - px * z, y: sy - py * z }, animate);
    },
    [moveTo]
  );
  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;

  const fit = useCallback(() => moveTo({ z: 1, x: 0, y: 0 }), [moveTo]);
  const actualSize = useCallback(() => moveTo({ z: clamp(naturalWidth / bw, MIN_Z, MAX_Z), x: 0, y: 0 }), [moveTo, naturalWidth, bw]);

  // Apply the default zoom preference once the viewport has been measured
  useEffect(() => {
    if (initialised.current || !size.w) return;
    initialised.current = true;
    if (settings.defaultZoom === "actual") moveTo({ z: clamp(naturalWidth / bw, MIN_Z, MAX_Z), x: 0, y: 0 }, false);
  }, [size.w, bw, naturalWidth, settings.defaultZoom, moveTo]);

  const resetAll = () => {
    setMode(settings.defaultView);
    setOverlays(settings.showOverlays);
    setHeat(settings.showHeatmap);
    onSelect?.(null);
    moveTo({ z: 1, x: 0, y: 0 });
  };

  /* ---------- focus the selected anomaly ---------- */
  useEffect(() => {
    if (selectedId === prevSelected.current) return;
    prevSelected.current = selectedId;
    if (!selectedId || !settings.autoFocus || !size.w || !showBoxes) return;
    const fnd = findings.find((x) => x.id === selectedId);
    if (!fnd) return;
    const { x, y, w, h } = fnd.box;
    const z = clamp(0.55 * Math.min(size.w / (w * bw), size.h / (h * bh)), 1.4, 4);
    moveTo({ z, x: -(x + w / 2 - 0.5) * bw * z, y: -(y + h / 2 - 0.5) * bh * z });
  }, [selectedId, size, findings, bw, bh, moveTo, settings.autoFocus, showBoxes]);

  /* ---------- ctrl + wheel zoom (native listener so we can preventDefault) ---------- */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left - rect.width / 2;
      const sy = e.clientY - rect.top - rect.height / 2;
      zoomAtRef.current(viewRef.current.z * Math.exp(-e.deltaY * 0.004), sx, sy, false);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  /* ---------- pointer interactions: drag to pan, pinch to zoom ---------- */
  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    g.moved = false;
    if (pointers.current.size === 1) {
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.vx = viewRef.current.x;
      g.vy = viewRef.current.y;
      g.panning = false;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      g.moved = true;
    }
  };

  const onPointerMove = (e) => {
    const g = gesture.current;
    const el = viewportRef.current;
    // coordinate read-out (written straight to the DOM — no re-render)
    if (coordRef.current && el) {
      const rect = el.getBoundingClientRect();
      const v = viewRef.current;
      const nx = (e.clientX - rect.left - rect.width / 2 - v.x) / v.z / bw + 0.5;
      const ny = (e.clientY - rect.top - rect.height / 2 - v.y) / v.z / bh + 0.5;
      coordRef.current.textContent = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1 ? `x ${nx.toFixed(3)}  y ${ny.toFixed(3)}` : "x —  y —";
    }
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2 && el) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.pinch) {
        const rect = el.getBoundingClientRect();
        const mx = (a.x + b.x) / 2 - rect.left - rect.width / 2;
        const my = (a.y + b.y) / 2 - rect.top - rect.height / 2;
        zoomAt(viewRef.current.z * (dist / g.pinch), mx, my, false);
      }
      g.pinch = dist;
      return;
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.panning && Math.hypot(dx, dy) > 5) {
      g.panning = true;
      g.moved = true;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setDragging(true);
    }
    if (g.panning) moveTo({ z: viewRef.current.z, x: g.vx + dx, y: g.vy + dy }, false);
  };

  const endPointer = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) {
      gesture.current.panning = false;
      gesture.current.pinch = 0;
      setDragging(false);
    }
  };

  // After a drag, swallow the click so we don't accidentally select/deselect
  const onClickCapture = (e) => {
    if (gesture.current.moved) {
      e.stopPropagation();
      gesture.current.moved = false;
    }
  };

  const onViewportClick = (e) => {
    if (e.target.closest?.("[data-box], [data-card]")) return;
    onSelect?.(null);
  };

  const onDoubleClick = (e) => {
    if (e.target.closest?.("[data-box], [data-card]")) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left - rect.width / 2;
    const sy = e.clientY - rect.top - rect.height / 2;
    if (viewRef.current.z > 1.5) fit();
    else zoomAt(2.6, sx, sy);
  };

  /* ---------- finding navigation ---------- */
  const selectedIndex = findings.findIndex((x) => x.id === selectedId);
  const step = (dir) => {
    if (!findings.length) return;
    const next = selectedIndex < 0 ? (dir > 0 ? 0 : findings.length - 1) : (selectedIndex + dir + findings.length) % findings.length;
    if (!showBoxes) {
      setMode("annotated");
      setOverlays(true);
    }
    onSelect?.(findings[next].id);
  };

  const onKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    const k = e.key;
    if (k === "+" || k === "=") zoomAt(view.z * 1.4);
    else if (k === "-" || k === "_") zoomAt(view.z / 1.4);
    else if (k === "0") fit();
    else if (k === "]") step(1);
    else if (k === "[") step(-1);
    else if (k === "o" || k === "O") setOverlays((o) => !o);
    else if (k === "Escape") onSelect?.(null);
    else if (k.startsWith("Arrow")) {
      e.preventDefault();
      const d = 60;
      moveTo({ ...view, x: view.x + (k === "ArrowLeft" ? d : k === "ArrowRight" ? -d : 0), y: view.y + (k === "ArrowUp" ? d : k === "ArrowDown" ? -d : 0) }, false);
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else wrapRef.current?.requestFullscreen?.().catch(() => {});
  };

  /* ---------- floating info card for the selected finding ---------- */
  const selected = findings.find((x) => x.id === selectedId);
  const card = useMemo(() => {
    if (!selected || !showBoxes || !size.w) return null;
    const { x, y, w, h } = selected.box;
    const left = size.w / 2 + view.x + (x - 0.5) * bw * view.z;
    const top = size.h / 2 + view.y + (y - 0.5) * bh * view.z;
    const right = left + w * bw * view.z;
    const bottom = top + h * bh * view.z;
    if (size.w < 480) return { docked: true };
    const width = Math.min(CARD_W, size.w - 16);
    let cx = right + 14;
    let cy = clamp(top, 8, size.h - CARD_H - 8);
    if (cx + width > size.w - 8) cx = left - width - 14;
    if (cx < 8) {
      cx = clamp(left + (right - left) / 2 - width / 2, 8, size.w - width - 8);
      cy = bottom + 14;
      if (cy + CARD_H > size.h - 8) cy = Math.max(8, top - CARD_H - 14);
    }
    return { x: cx, y: cy, width };
  }, [selected, showBoxes, size, view, bw, bh]);

  const transition = animating ? "transform 0.45s cubic-bezier(0.2,0.8,0.2,1), --z 0.45s cubic-bezier(0.2,0.8,0.2,1)" : "none";
  const ready = size.w > 0;
  const zoomPct = Math.round(((bw * view.z) / naturalWidth) * 100);
  const hasFindings = findings.length > 0;

  return (
    <div ref={wrapRef} className={clsx("panel flex flex-col overflow-hidden", isFs && "!rounded-none bg-bg")}>
      {/* ---------- toolbar ---------- */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="flex rounded-lg border border-line bg-surface-2 p-0.5" role="group" aria-label="Image version">
          {[
            ["annotated", "Annotated", ScanLine],
            ["original", "Original", Eye],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={clsx(
                "focus-ring flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                mode === id ? "bg-accent text-on-accent" : "text-mute hover:text-ink"
              )}
            >
              <Icon size={13} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <ToggleButton active={overlays && annotated} onClick={() => setOverlays((o) => !o)} icon={overlays ? Eye : EyeOff} label="Overlays" disabled={!annotated || !hasFindings} />
        <ToggleButton active={heat && annotated} onClick={() => setHeat((h) => !h)} icon={Flame} label="Heatmap" disabled={!annotated || !hasFindings} />

        <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">
          <IconBtn icon={ChevronLeft} label="Previous finding ([)" onClick={() => step(-1)} disabled={!hasFindings} />
          <IconBtn icon={ChevronRight} label="Next finding (])" onClick={() => step(1)} disabled={!hasFindings} />
        </div>

        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">
          <IconBtn icon={ZoomOut} label="Zoom out (−)" onClick={() => zoomAt(view.z / 1.4)} disabled={view.z <= MIN_Z} />
          <button
            type="button"
            onClick={actualSize}
            title="Actual size (100%)"
            className="focus-ring h-8 min-w-[3.25rem] rounded-md px-1 font-mono text-[11px] tabular-nums text-mute hover:bg-surface-3 hover:text-ink"
          >
            {zoomPct}%
          </button>
          <IconBtn icon={ZoomIn} label="Zoom in (+)" onClick={() => zoomAt(view.z * 1.4)} disabled={view.z >= MAX_Z} />
          <IconBtn icon={Maximize2} label="Fit to screen (0)" onClick={fit} />
          <IconBtn icon={RotateCcw} label="Reset view" onClick={resetAll} />
          <IconBtn icon={isFs ? Minimize : Maximize} label={isFs ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen} />
        </div>
      </div>

      {/* ---------- viewport ---------- */}
      <div
        ref={viewportRef}
        tabIndex={0}
        role="application"
        aria-label={`Forensic image viewer${fileName ? ` for ${fileName}` : ""}. Drag to pan, Ctrl plus scroll to zoom, plus and minus keys to zoom, bracket keys to step through findings.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onClickCapture={onClickCapture}
        onClick={onViewportClick}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
        className={clsx(
          "relative w-full select-none overflow-hidden bg-black",
          dragging ? "cursor-grabbing" : "cursor-grab",
          isFs && "min-h-0 flex-1"
        )}
        style={{
          ...(isFs ? {} : { aspectRatio: String(ar), maxHeight: "72vh", minHeight: 260 }),
          touchAction: view.z > 1.02 ? "none" : "pan-y",
          backgroundImage: "radial-gradient(circle at 50% 50%, #0b1220, #02040a)",
        }}
      >
        {ready && (
          <div
            className="absolute"
            style={{
              left: "50%",
              top: "50%",
              width: bw,
              height: bh,
              marginLeft: -bw / 2,
              marginTop: -bh / 2,
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
              transformOrigin: "center",
              transition,
              "--z": view.z,
              willChange: "transform",
            }}
          >
            {src ? (
              <img
                src={src}
                alt={fileName ? `Image under inspection: ${fileName}` : "Image under inspection"}
                draggable={false}
                onLoad={(e) => {
                  const r = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight;
                  if (Number.isFinite(r) && Math.abs(r - ar) > 0.01) setAr(r);
                }}
                className="pointer-events-none block h-full w-full select-none object-fill"
                style={{
                  filter: annotated ? "contrast(1.06) saturate(0.82) brightness(0.9)" : "none",
                  transition: "filter 0.4s",
                }}
              />
            ) : (
              <div className="hatch flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-2 text-mute">
                <ImageOff style={{ width: "calc(36px / var(--z))", height: "calc(36px / var(--z))" }} />
              </div>
            )}

            {/* analysis grid overlay */}
            {annotated && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(34,211,238,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.10) 1px, transparent 1px)",
                  backgroundSize: "10% 10%",
                  boxShadow: "inset 0 0 90px rgba(0,0,0,0.55)",
                }}
              />
            )}

            {scanning && annotated && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="scan-line once">
                  <div className="scan-trail" />
                </div>
              </div>
            )}

            {showBoxes &&
              findings.map((fnd, i) => (
                <BoundingBox
                  key={fnd.id}
                  finding={fnd}
                  number={i + 1}
                  selected={fnd.id === selectedId}
                  hovered={fnd.id === hoveredId}
                  dimmed={dimmedIds?.has(fnd.id)}
                  heat={heat}
                  onSelect={onSelect}
                  onHover={onHover}
                />
              ))}
          </div>
        )}

        {/* HUD */}
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md border border-white/10 bg-black/55 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest text-cyan-200 backdrop-blur">
          <span className="relative flex h-2 w-2">
            <span className="ping-soft absolute inline-flex h-full w-full rounded-full bg-cyan-300" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" />
          </span>
          {annotated ? "Annotated" : "Original"} · {findings.length} {findings.length === 1 ? "anomaly" : "anomalies"}
        </div>

        {!fullRes && (
          <div className="absolute inset-x-3 top-14 z-40 flex flex-wrap items-center gap-2 rounded-lg border border-warn/40 bg-black/75 px-3 py-2 text-xs text-amber-100 backdrop-blur sm:left-auto sm:right-3 sm:top-3 sm:max-w-xs">
            <ImageOff size={14} className="shrink-0 text-warn" />
            <span className="min-w-0 flex-1">{src ? "Low-resolution preview — the original isn't stored after a reload." : "Original image not available after reload."}</span>
            {onRestoreImage && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onRestoreImage(file);
                    e.target.value = "";
                  }}
                />
                <Button size="xs" variant="outline" icon={Upload} onClick={() => fileRef.current?.click()}>
                  Re-upload
                </Button>
              </>
            )}
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 hidden flex-col gap-1 sm:flex">
          <span className="rounded bg-black/55 px-2 py-1 font-mono text-[10px] text-slate-300 backdrop-blur">
            <Move size={10} className="mr-1 inline" aria-hidden="true" />
            Drag to pan · Ctrl+scroll to zoom · Double-click to zoom
          </span>
          <span ref={coordRef} className="w-fit rounded bg-black/55 px-2 py-0.5 font-mono text-[10px] text-cyan-200 backdrop-blur">
            x —  y —
          </span>
        </div>

        {/* Floating information card */}
        {card && selected && (
          <div
            data-card
            className={clsx(
              "pop-in z-50 rounded-xl border bg-black/85 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md",
              card.docked ? "absolute inset-x-2 bottom-2" : "absolute"
            )}
            style={
              card.docked
                ? { borderColor: SEV_COLOR[selected.severity] }
                : {
                    left: card.x,
                    top: card.y,
                    width: card.width,
                    borderColor: SEV_COLOR[selected.severity],
                    transition: animating ? "left 0.45s cubic-bezier(0.2,0.8,0.2,1), top 0.45s cubic-bezier(0.2,0.8,0.2,1)" : "none",
                    boxShadow: `0 0 30px -8px ${SEV_COLOR[selected.severity]}`,
                  }
            }
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold text-black" style={{ background: SEV_COLOR[selected.severity] }}>
                {selectedIndex + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold leading-tight">{selected.title}</h4>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={selected.severity} />
                  <span className="font-mono text-[11px] text-slate-300">{selected.confidence}% conf.</span>
                </div>
              </div>
              <button type="button" onClick={() => onSelect?.(null)} aria-label="Close finding card" className="focus-ring rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X size={14} />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{selected.description}</p>
            <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">
              <span className="font-mono text-[9px] uppercase tracking-widest text-violet-300">Simulated finding</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => step(-1)} aria-label="Previous finding" className="focus-ring rounded p-1 text-slate-300 hover:bg-white/10">
                  <ChevronLeft size={14} />
                </button>
                <button type="button" onClick={() => step(1)} aria-label="Next finding" className="focus-ring rounded p-1 text-slate-300 hover:bg-white/10">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}

        {!hasFindings && ready && annotated && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="rounded-full border border-accent/40 bg-black/70 px-3 py-1.5 text-xs text-cyan-100 backdrop-blur">
              No anomalies above the simulated threshold
            </span>
          </div>
        )}
      </div>

      {/* ---------- numbered legend ---------- */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2.5" role="group" aria-label="Legend">
        <span className="hud-label mr-1">Legend</span>
        {hasFindings ? (
          findings.map((fnd, i) => {
            const active = fnd.id === selectedId;
            return (
              <button
                key={fnd.id}
                type="button"
                onClick={() => {
                  if (!showBoxes) {
                    setMode("annotated");
                    setOverlays(true);
                  }
                  onSelect?.(active ? null : fnd.id);
                }}
                onMouseEnter={() => onHover?.(fnd.id)}
                onMouseLeave={() => onHover?.(null)}
                aria-pressed={active}
                className={clsx(
                  "focus-ring flex max-w-[11rem] items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-[11px] transition-colors",
                  active ? "border-line-strong bg-surface-3 text-ink" : "border-line bg-surface-2 text-mute hover:text-ink",
                  dimmedIds?.has(fnd.id) && "opacity-40"
                )}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-black" style={{ background: SEV_COLOR[fnd.severity] }}>
                  {i + 1}
                </span>
                <span className="truncate">{fnd.title}</span>
              </button>
            );
          })
        ) : (
          <span className="text-xs text-mute">No markers — nothing was flagged for this image.</span>
        )}
        <span className="ml-auto hidden items-center gap-3 text-[10px] text-mute md:flex">
          {["High", "Medium", "Low"].map((s) => (
            <span key={s} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm" style={{ background: SEV_COLOR[s] }} />
              {s}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
