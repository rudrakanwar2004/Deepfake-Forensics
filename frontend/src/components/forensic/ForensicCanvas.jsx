
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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

import BoundingBox, {
  SEV_COLOR,
} from "./BoundingBox.jsx";


/* ---------------------------------
   Configuration
--------------------------------- */

const MIN_Z = 0.6;
const MAX_Z = 8;

const CARD_W = 272;
const CARD_H = 168;

const DEFAULT_ASPECT = 1.5;
const DEFAULT_COLOR = "var(--mute)";


/* ---------------------------------
   Helpers
--------------------------------- */

function normalizeSeverity(value) {
  const severity = String(value ?? "")
    .trim()
    .toLowerCase();

  if (severity === "high") return "High";
  if (severity === "medium") return "Medium";
  if (severity === "low") return "Low";

  return "Unrated";
}


function getSeverityColor(value) {
  const severity = normalizeSeverity(value);

  return (
    SEV_COLOR?.[severity] ||
    SEV_COLOR?.Unrated ||
    DEFAULT_COLOR
  );
}


function isValidBox(box) {
  if (
    !box ||
    typeof box !== "object" ||
    Array.isArray(box)
  ) {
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


function isValidScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}


function sameId(first, second) {
  if (
    first === null ||
    first === undefined ||
    second === null ||
    second === undefined
  ) {
    return first === second;
  }

  return String(first) === String(second);
}


function getFindingKey(finding, index) {
  if (
    finding?.id !== null &&
    finding?.id !== undefined &&
    String(finding.id).trim() !== ""
  ) {
    return String(finding.id);
  }

  return `finding-${index}`;
}


function getFindingLabel(finding, index) {
  return (
    typeof finding?.title === "string" &&
    finding.title.trim()
      ? finding.title.trim()
      : `Finding ${index + 1}`
  );
}


function getSafeAspect(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  )
    ? value
    : DEFAULT_ASPECT;
}


function getSafeDimension(value, fallback = 1) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  )
    ? value
    : fallback;
}


/* ---------------------------------
   Toolbar buttons
--------------------------------- */

function ToggleButton({
  active,
  onClick,
  icon: Icon,
  label,
  disabled = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={label}
      className={clsx(
        "focus-ring flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        active
          ? "border-accent/50 bg-accent/10 text-accent"
          : "border-line bg-surface-2 text-mute hover:text-ink"
      )}
    >
      <Icon size={14} aria-hidden="true" />

      <span className="hidden sm:inline">
        {label}
      </span>
    </button>
  );
}


function IconBtn({
  onClick,
  icon: Icon,
  label,
  disabled = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="focus-ring flex h-8 w-8 items-center justify-center rounded-md text-mute transition-colors hover:bg-surface-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon size={15} aria-hidden="true" />
    </button>
  );
}


/* ---------------------------------
   Main component
--------------------------------- */

export default function ForensicCanvas({
  src,
  fullRes = true,
  aspect = DEFAULT_ASPECT,
  naturalWidth = 1200,
  findings = [],
  selectedId,
  onSelect,
  hoveredId,
  onHover,
  dimmedIds,
  onRestoreImage,
  fileName,
}) {
  const { settings = {} } = useApp();

  /* ---------- refs ---------- */

  const wrapRef = useRef(null);
  const viewportRef = useRef(null);
  const coordRef = useRef(null);
  const fileRef = useRef(null);

  const animTimer = useRef(null);

  const pointers = useRef(new Map());

  const initialised = useRef(false);
  const previousSrc = useRef(src);
  const previousSelected = useRef(selectedId);

  const gesture = useRef({
    moved: false,
    panning: false,
    startX: 0,
    startY: 0,
    vx: 0,
    vy: 0,
    pinch: 0,
  });


  /* ---------- state ---------- */

  const [size, setSize] = useState({
    w: 0,
    h: 0,
  });

  const [view, setView] = useState({
    z: 1,
    x: 0,
    y: 0,
  });

  const viewRef = useRef(view);
  viewRef.current = view;

  const [animating, setAnimating] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [mode, setMode] = useState(
    settings.defaultView === "original"
      ? "original"
      : "annotated"
  );

  const [overlays, setOverlays] = useState(
    settings.showOverlays ?? true
  );

  const [heat, setHeat] = useState(
    settings.showHeatmap ?? false
  );

  const [isFs, setIsFs] = useState(false);
  const [imageError, setImageError] = useState(false);

  const initialAspect = getSafeAspect(aspect);

  const [ar, setAr] = useState(initialAspect);


  /* ---------- safe dimensions ---------- */

  const safeNaturalWidth = getSafeDimension(
    naturalWidth,
    1200
  );


  /* ---------------------------------
     Normalize findings and IDs
  --------------------------------- */

  const safeFindings = useMemo(() => {
    if (!Array.isArray(findings)) {
      return [];
    }

    return findings.filter(
      (finding) =>
        finding &&
        typeof finding === "object" &&
        !Array.isArray(finding)
    );
  }, [findings]);


  const normalizedFindings = useMemo(() => {
    return safeFindings.map((finding, index) => {
      const id = getFindingKey(finding, index);

      // Keep the original finding data unchanged.
      // Supply a consistent ID to child components.
      const normalizedFinding =
        finding.id === null ||
        finding.id === undefined ||
        String(finding.id).trim() === ""
          ? {
              ...finding,
              id,
            }
          : finding;

      return {
        finding: normalizedFinding,
        original: finding,
        id,
        index,
      };
    });
  }, [safeFindings]);


  const findingsWithBoxes = useMemo(
    () =>
      normalizedFindings.filter(
        (item) => isValidBox(item.finding.box)
      ),
    [normalizedFindings]
  );


  /* ---------------------------------
     Derived viewer state
  --------------------------------- */

  const annotated = mode === "annotated";
  const showBoxes = annotated && overlays;

  // Dimensions of the image fitted inside the viewport.
  const bw = Math.max(
    1,
    Math.min(
      size.w || 1,
      (size.h || 1) * ar
    )
  );

  const bh = Math.max(1, bw / ar);

  const hasFindings = normalizedFindings.length > 0;
  const hasBoxes = findingsWithBoxes.length > 0;

  const ready = size.w > 0 && size.h > 0;


  const selectedItem = useMemo(
    () =>
      normalizedFindings.find(
        (item) => sameId(item.id, selectedId)
      ) || null,
    [normalizedFindings, selectedId]
  );

  const selected = selectedItem?.finding || null;

  const selectedIndex = selectedItem
    ? selectedItem.index
    : -1;

  const selectedColor = selected
    ? getSeverityColor(selected.severity)
    : DEFAULT_COLOR;


  const dimmedKeySet = useMemo(() => {
    if (!dimmedIds) {
      return new Set();
    }

    try {
      return new Set(
        Array.from(dimmedIds).map(String)
      );
    } catch {
      return new Set();
    }
  }, [dimmedIds]);


  /* ---------------------------------
     Measuring viewport
  --------------------------------- */

  useEffect(() => {
    const element = viewportRef.current;

    if (!element) {
      return undefined;
    }

    if (typeof ResizeObserver === "undefined") {
      const updateSize = () => {
        const rect = element.getBoundingClientRect();

        setSize({
          w: rect.width,
          h: rect.height,
        });
      };

      updateSize();

      window.addEventListener("resize", updateSize);

      return () => {
        window.removeEventListener("resize", updateSize);
      };
    }

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;

      const { width, height } = entry.contentRect;

      setSize({
        w: width,
        h: height,
      });
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);


  /* ---------------------------------
     Fullscreen state
  --------------------------------- */

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFs(
        document.fullscreenElement === wrapRef.current
      );
    };

    document.addEventListener(
      "fullscreenchange",
      handleFullscreenChange
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);


  /* ---------------------------------
     Timer and pointer cleanup
  --------------------------------- */

  useEffect(() => {
    return () => {
      if (animTimer.current) {
        window.clearTimeout(animTimer.current);
      }

      pointers.current.clear();
    };
  }, []);


  /* ---------------------------------
     Reset when image changes
  --------------------------------- */

  useEffect(() => {
    if (previousSrc.current === src) {
      return;
    }

    previousSrc.current = src;

    initialised.current = false;

    setImageError(false);
    setAr(initialAspect);

    setMode(
      settings.defaultView === "original"
        ? "original"
        : "annotated"
    );

    setOverlays(settings.showOverlays ?? true);
    setHeat(settings.showHeatmap ?? false);

    setView({
      z: 1,
      x: 0,
      y: 0,
    });

    setAnimating(false);
    setDragging(false);

    if (animTimer.current) {
      window.clearTimeout(animTimer.current);
      animTimer.current = null;
    }

    pointers.current.clear();

    gesture.current = {
      moved: false,
      panning: false,
      startX: 0,
      startY: 0,
      vx: 0,
      vy: 0,
      pinch: 0,
    };

    onSelect?.(null);
    onHover?.(null);

  }, [
    src,
    initialAspect,
    settings.defaultView,
    settings.showOverlays,
    settings.showHeatmap,
    onSelect,
    onHover,
  ]);


  /* ---------------------------------
     View helpers
  --------------------------------- */

  const clampView = useCallback(
    (nextView) => {
      const zoom = clamp(
        nextView.z,
        MIN_Z,
        MAX_Z
      );

      const maxX =
        Math.max(
          0,
          (bw * zoom - size.w) / 2
        ) +
        size.w * 0.25;

      const maxY =
        Math.max(
          0,
          (bh * zoom - size.h) / 2
        ) +
        size.h * 0.25;

      return {
        z: zoom,

        x: clamp(
          Number.isFinite(nextView.x) ? nextView.x : 0,
          -maxX,
          maxX
        ),

        y: clamp(
          Number.isFinite(nextView.y) ? nextView.y : 0,
          -maxY,
          maxY
        ),
      };
    },
    [bw, bh, size.w, size.h]
  );


  const moveTo = useCallback(
    (nextView, animate = true) => {
      if (animTimer.current) {
        window.clearTimeout(animTimer.current);
        animTimer.current = null;
      }

      if (animate && settings.animations) {
        setAnimating(true);

        animTimer.current = window.setTimeout(() => {
          setAnimating(false);
          animTimer.current = null;
        }, 480);
      } else {
        setAnimating(false);
      }

      setView(clampView(nextView));
    },
    [clampView, settings.animations]
  );


  const zoomAt = useCallback(
    (
      newZoom,
      screenX = 0,
      screenY = 0,
      animate = true
    ) => {
      const current = viewRef.current;

      const zoom = clamp(
        newZoom,
        MIN_Z,
        MAX_Z
      );

      // Preserve the image position beneath the pointer.
      const imageX =
        (screenX - current.x) / current.z;

      const imageY =
        (screenY - current.y) / current.z;

      moveTo(
        {
          z: zoom,
          x: screenX - imageX * zoom,
          y: screenY - imageY * zoom,
        },
        animate
      );
    },
    [moveTo]
  );


  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;


  const fit = useCallback(() => {
    moveTo({
      z: 1,
      x: 0,
      y: 0,
    });
  }, [moveTo]);


  const actualSize = useCallback(() => {
    if (
      !bw ||
      !Number.isFinite(safeNaturalWidth) ||
      safeNaturalWidth <= 0
    ) {
      return;
    }

    moveTo({
      z: clamp(
        safeNaturalWidth / bw,
        MIN_Z,
        MAX_Z
      ),
      x: 0,
      y: 0,
    });
  }, [moveTo, safeNaturalWidth, bw]);


  /* ---------------------------------
     Default zoom preference
  --------------------------------- */

  useEffect(() => {
    if (
      initialised.current ||
      !size.w ||
      !size.h
    ) {
      return;
    }

    initialised.current = true;

    if (settings.defaultZoom === "actual") {
      moveTo(
        {
          z: clamp(
            safeNaturalWidth / bw,
            MIN_Z,
            MAX_Z
          ),
          x: 0,
          y: 0,
        },
        false
      );
    }
  }, [
    size.w,
    size.h,
    bw,
    safeNaturalWidth,
    settings.defaultZoom,
    moveTo,
  ]);


  /* ---------------------------------
     Reset controls
  --------------------------------- */

  const resetAll = () => {
    setMode(
      settings.defaultView === "original"
        ? "original"
        : "annotated"
    );

    setOverlays(settings.showOverlays ?? true);
    setHeat(settings.showHeatmap ?? false);

    onSelect?.(null);
    onHover?.(null);

    fit();
  };


  /* ---------------------------------
     Focus selected finding
  --------------------------------- */

  useEffect(() => {
    if (sameId(selectedId, previousSelected.current)) {
      return;
    }

    previousSelected.current = selectedId;

    if (
      selectedId === null ||
      selectedId === undefined ||
      !settings.autoFocus ||
      !size.w ||
      !showBoxes
    ) {
      return;
    }

    const item = findingsWithBoxes.find(
      (entry) => sameId(entry.id, selectedId)
    );

    if (!item) return;

    const { x, y, w, h } = item.finding.box;

    const zoom = clamp(
      0.55 *
        Math.min(
          size.w / (w * bw),
          size.h / (h * bh)
        ),
      1.4,
      4
    );

    moveTo({
      z: zoom,
      x: -(x + w / 2 - 0.5) * bw * zoom,
      y: -(y + h / 2 - 0.5) * bh * zoom,
    });

  }, [
    selectedId,
    size,
    findingsWithBoxes,
    bw,
    bh,
    moveTo,
    settings.autoFocus,
    showBoxes,
  ]);


  /* ---------------------------------
     Ctrl + wheel zoom
  --------------------------------- */

  useEffect(() => {
    const element = viewportRef.current;

    if (!element) {
      return undefined;
    }

    const handleWheel = (event) => {
      if (!(event.ctrlKey || event.metaKey)) {
        return;
      }

      event.preventDefault();

      const rect = element.getBoundingClientRect();

      const screenX =
        event.clientX -
        rect.left -
        rect.width / 2;

      const screenY =
        event.clientY -
        rect.top -
        rect.height / 2;

      zoomAtRef.current(
        viewRef.current.z *
          Math.exp(-event.deltaY * 0.004),
        screenX,
        screenY,
        false
      );
    };

    element.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      element.removeEventListener(
        "wheel",
        handleWheel
      );
    };
  }, []);


  /* ---------------------------------
     Pointer down
  --------------------------------- */

  const onPointerDown = (event) => {
    if (
      event.pointerType === "mouse" &&
      event.button !== 0
    ) {
      return;
    }

    // Do not intercept controls or finding markers.
    if (
      event.target.closest?.(
        "button, [data-box], [data-card], [data-no-pan]"
      )
    ) {
      return;
    }

    const element = viewportRef.current;

    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    try {
      element?.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture may not be available.
    }

    const currentGesture = gesture.current;

    currentGesture.moved = false;

    if (pointers.current.size === 1) {
      currentGesture.startX = event.clientX;
      currentGesture.startY = event.clientY;

      currentGesture.vx = viewRef.current.x;
      currentGesture.vy = viewRef.current.y;

      currentGesture.panning = false;
      currentGesture.pinch = 0;

    } else if (pointers.current.size === 2) {
      const [first, second] = [
        ...pointers.current.values(),
      ];

      currentGesture.pinch = Math.hypot(
        first.x - second.x,
        first.y - second.y
      );

      currentGesture.moved = true;
      currentGesture.panning = false;

      setDragging(false);
    }
  };


  /* ---------------------------------
     Pointer move
  --------------------------------- */

  const onPointerMove = (event) => {
    const currentGesture = gesture.current;
    const element = viewportRef.current;

    // Update coordinate readout without React rendering.
    if (coordRef.current && element && ready) {
      const rect = element.getBoundingClientRect();
      const currentView = viewRef.current;

      const normalizedX =
        (
          event.clientX -
          rect.left -
          rect.width / 2 -
          currentView.x
        ) /
          currentView.z /
          bw +
        0.5;

      const normalizedY =
        (
          event.clientY -
          rect.top -
          rect.height / 2 -
          currentView.y
        ) /
          currentView.z /
          bh +
        0.5;

      coordRef.current.textContent =
        normalizedX >= 0 &&
        normalizedX <= 1 &&
        normalizedY >= 0 &&
        normalizedY <= 1
          ? `x ${normalizedX.toFixed(3)}  y ${normalizedY.toFixed(3)}`
          : "x —  y —";
    }

    if (!pointers.current.has(event.pointerId)) {
      return;
    }

    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });


    /* ---------- Pinch zoom ---------- */

    if (
      pointers.current.size === 2 &&
      element
    ) {
      const [first, second] = [
        ...pointers.current.values(),
      ];

      const distance = Math.hypot(
        first.x - second.x,
        first.y - second.y
      );

      if (currentGesture.pinch > 0) {
        const rect = element.getBoundingClientRect();

        const midpointX =
          (first.x + second.x) / 2 -
          rect.left -
          rect.width / 2;

        const midpointY =
          (first.y + second.y) / 2 -
          rect.top -
          rect.height / 2;

        zoomAt(
          viewRef.current.z *
            (distance / currentGesture.pinch),
          midpointX,
          midpointY,
          false
        );
      }

      currentGesture.pinch = distance;
      currentGesture.moved = true;

      return;
    }


    /* ---------- Single-pointer pan ---------- */

    const deltaX =
      event.clientX - currentGesture.startX;

    const deltaY =
      event.clientY - currentGesture.startY;

    if (
      !currentGesture.panning &&
      Math.hypot(deltaX, deltaY) > 5
    ) {
      currentGesture.panning = true;
      currentGesture.moved = true;

      setDragging(true);
    }

    if (currentGesture.panning) {
      moveTo(
        {
          z: viewRef.current.z,
          x: currentGesture.vx + deltaX,
          y: currentGesture.vy + deltaY,
        },
        false
      );
    }
  };


  /* ---------------------------------
     Pointer cleanup
  --------------------------------- */

  const endPointer = (event) => {
    if (!pointers.current.has(event.pointerId)) {
      return;
    }

    pointers.current.delete(event.pointerId);

    if (pointers.current.size === 0) {
      gesture.current.panning = false;
      gesture.current.pinch = 0;

      setDragging(false);

    } else if (pointers.current.size === 1) {
      const remaining = [
        ...pointers.current.values(),
      ][0];

      gesture.current.startX = remaining.x;
      gesture.current.startY = remaining.y;

      gesture.current.vx = viewRef.current.x;
      gesture.current.vy = viewRef.current.y;

      gesture.current.panning = false;
      gesture.current.pinch = 0;
    }
  };


  /* ---------------------------------
     Click handling
  --------------------------------- */

  const onClickCapture = (event) => {
    if (!gesture.current.moved) {
      return;
    }

    // A drag or pinch must never become a click.
    event.preventDefault();
    event.stopPropagation();

    gesture.current.moved = false;
  };


  const onViewportClick = (event) => {
    if (
      event.target.closest?.(
        "button, [data-box], [data-card], [data-no-pan]"
      )
    ) {
      return;
    }

    onSelect?.(null);
  };


  const onDoubleClick = (event) => {
    if (
      event.target.closest?.(
        "button, [data-box], [data-card], [data-no-pan]"
      )
    ) {
      return;
    }

    const rect =
      viewportRef.current?.getBoundingClientRect();

    if (!rect) return;

    const screenX =
      event.clientX -
      rect.left -
      rect.width / 2;

    const screenY =
      event.clientY -
      rect.top -
      rect.height / 2;

    if (viewRef.current.z > 1.5) {
      fit();
    } else {
      zoomAt(2.6, screenX, screenY);
    }
  };


  /* ---------------------------------
     Finding navigation
  --------------------------------- */

  const step = (direction) => {
    if (!normalizedFindings.length) {
      return;
    }

    const currentIndex = normalizedFindings.findIndex(
      (item) => sameId(item.id, selectedId)
    );

    const nextIndex =
      currentIndex < 0
        ? direction > 0
          ? 0
          : normalizedFindings.length - 1
        : (
            currentIndex +
            direction +
            normalizedFindings.length
          ) % normalizedFindings.length;

    if (!showBoxes) {
      setMode("annotated");
      setOverlays(true);
    }

    onSelect?.(normalizedFindings[nextIndex].id);
  };


  /* ---------------------------------
     Keyboard controls
  --------------------------------- */

  const onKeyDown = (event) => {
    if (event.target !== event.currentTarget) {
      return;
    }

    const key = event.key;

    if (key === "+" || key === "=") {
      event.preventDefault();
      zoomAt(viewRef.current.z * 1.4);

    } else if (key === "-" || key === "_") {
      event.preventDefault();
      zoomAt(viewRef.current.z / 1.4);

    } else if (key === "0") {
      event.preventDefault();
      fit();

    } else if (key === "]") {
      event.preventDefault();
      step(1);

    } else if (key === "[") {
      event.preventDefault();
      step(-1);

    } else if (key.toLowerCase() === "o") {
      event.preventDefault();
      setOverlays((current) => !current);

    } else if (key === "Escape") {
      onSelect?.(null);

    } else if (key.startsWith("Arrow")) {
      event.preventDefault();

      const distance = 60;
      const current = viewRef.current;

      moveTo(
        {
          ...current,

          x:
            current.x +
            (
              key === "ArrowLeft"
                ? distance
                : key === "ArrowRight"
                  ? -distance
                  : 0
            ),

          y:
            current.y +
            (
              key === "ArrowUp"
                ? distance
                : key === "ArrowDown"
                  ? -distance
                  : 0
            ),
        },
        false
      );
    }
  };


  /* ---------------------------------
     Fullscreen
  --------------------------------- */

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch?.(() => {
        // Fullscreen exit may be denied.
      });

      return;
    }

    const request =
      wrapRef.current?.requestFullscreen?.();

    request?.catch?.(() => {
      // Fullscreen may be unavailable or denied.
    });
  };


  /* ---------------------------------
     Selected finding card
  --------------------------------- */

  const card = useMemo(() => {
    if (
      !selected ||
      !showBoxes ||
      !size.w ||
      !isValidBox(selected.box)
    ) {
      return null;
    }

    const { x, y, w, h } = selected.box;

    const left =
      size.w / 2 +
      view.x +
      (x - 0.5) * bw * view.z;

    const top =
      size.h / 2 +
      view.y +
      (y - 0.5) * bh * view.z;

    const right =
      left + w * bw * view.z;

    const bottom =
      top + h * bh * view.z;

    if (size.w < 480) {
      return {
        docked: true,
      };
    }

    const width = Math.min(
      CARD_W,
      size.w - 16
    );

    let cardX = right + 14;

    let cardY = clamp(
      top,
      8,
      Math.max(8, size.h - CARD_H - 8)
    );

    if (cardX + width > size.w - 8) {
      cardX = left - width - 14;
    }

    if (cardX < 8) {
      cardX = clamp(
        left + (right - left) / 2 - width / 2,
        8,
        Math.max(8, size.w - width - 8)
      );

      cardY = bottom + 14;

      if (cardY + CARD_H > size.h - 8) {
        cardY = Math.max(
          8,
          top - CARD_H - 14
        );
      }
    }

    return {
      x: cardX,
      y: cardY,
      width,
    };
  }, [
    selected,
    showBoxes,
    size,
    view,
    bw,
    bh,
  ]);


  /* ---------------------------------
     Display values
  --------------------------------- */

  const transition = animating
    ? "transform 0.45s cubic-bezier(0.2,0.8,0.2,1)"
    : "none";

  const zoomPct = Math.round(
    (bw * view.z * 100) / safeNaturalWidth
  );


  /* ---------------------------------
     Image restoration
  --------------------------------- */

  const handleRestore = (event) => {
    const file = event.target.files?.[0];

    if (file) {
      onRestoreImage?.(file);
    }

    // Allow selecting the same file again.
    event.target.value = "";
  };


  /* ---------------------------------
     Render
  --------------------------------- */

  return (
    <div
      ref={wrapRef}
      className={clsx(
        "panel flex flex-col overflow-hidden",
        isFs && "!rounded-none bg-bg"
      )}
    >

      {/* TOOLBAR */}

      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">

        {/* Image version */}

        <div
          className="flex rounded-lg border border-line bg-surface-2 p-0.5"
          role="group"
          aria-label="Image version"
        >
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
                mode === id
                  ? "bg-accent text-on-accent"
                  : "text-mute hover:text-ink"
              )}
            >
              <Icon size={13} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>


        {/* Overlays */}

        <ToggleButton
          active={overlays && annotated}
          onClick={() =>
            setOverlays((current) => !current)
          }
          icon={overlays ? Eye : EyeOff}
          label="Overlays"
          disabled={!annotated || !hasBoxes}
        />


        {/* Heatmap */}

        <ToggleButton
          active={heat && annotated}
          onClick={() =>
            setHeat((current) => !current)
          }
          icon={Flame}
          label="Heatmap"
          disabled={!annotated || !hasBoxes}
        />


        {/* Finding navigation */}

        <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">

          <IconBtn
            icon={ChevronLeft}
            label="Previous finding ([)"
            onClick={() => step(-1)}
            disabled={!hasFindings}
          />

          <IconBtn
            icon={ChevronRight}
            label="Next finding (])"
            onClick={() => step(1)}
            disabled={!hasFindings}
          />

        </div>


        {/* Zoom controls */}

        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">

          <IconBtn
            icon={ZoomOut}
            label="Zoom out (−)"
            onClick={() =>
              zoomAt(view.z / 1.4)
            }
            disabled={view.z <= MIN_Z}
          />

          <button
            type="button"
            onClick={actualSize}
            title="Actual size"
            className="focus-ring h-8 min-w-[3.25rem] rounded-md px-1 font-mono text-[11px] tabular-nums text-mute hover:bg-surface-3 hover:text-ink"
          >
            {zoomPct}%
          </button>

          <IconBtn
            icon={ZoomIn}
            label="Zoom in (+)"
            onClick={() =>
              zoomAt(view.z * 1.4)
            }
            disabled={view.z >= MAX_Z}
          />

          <IconBtn
            icon={Maximize2}
            label="Fit to screen (0)"
            onClick={fit}
          />

          <IconBtn
            icon={RotateCcw}
            label="Reset view"
            onClick={resetAll}
          />

          <IconBtn
            icon={isFs ? Minimize : Maximize}
            label={
              isFs
                ? "Exit full screen"
                : "Full screen"
            }
            onClick={toggleFullscreen}
          />

        </div>

      </div>


      {/* IMAGE VIEWPORT */}

      <div
        ref={viewportRef}
        tabIndex={0}
        role="application"
        aria-label={`Forensic image viewer${
          fileName ? ` for ${fileName}` : ""
        }. Drag to pan, Ctrl plus scroll to zoom, plus and minus keys to zoom, and bracket keys to navigate findings.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onLostPointerCapture={endPointer}
        onClickCapture={onClickCapture}
        onClick={onViewportClick}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
        className={clsx(
          "relative w-full select-none overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
          dragging
            ? "cursor-grabbing"
            : "cursor-grab",
          isFs && "min-h-0 flex-1"
        )}
        style={{
          ...(isFs
            ? {}
            : {
                aspectRatio: String(ar),
                maxHeight: "72vh",
                minHeight: 260,
              }),

          // Custom pointer handling owns pan and pinch gestures.
          touchAction: "none",

          backgroundImage:
            "radial-gradient(circle at 50% 50%, #0b1220, #02040a)",
        }}
      >

        {/* IMAGE AND ANNOTATIONS */}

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

              transform: `
                translate(${view.x}px, ${view.y}px)
                scale(${view.z})
              `,

              transformOrigin: "center",
              transition,

              // BoundingBox uses this to keep its visual
              // stroke and badges consistent during zoom.
              "--z": view.z,

              willChange: "transform",
            }}
          >

            {/* Original image */}

            {src && !imageError ? (
              <img
                key={src}
                src={src}
                alt={
                  fileName
                    ? `Image under inspection: ${fileName}`
                    : "Image under inspection"
                }
                draggable={false}
                onError={() => {
                  setImageError(true);
                }}
                onLoad={(event) => {
                  const image = event.currentTarget;

                  if (
                    image.naturalWidth <= 0 ||
                    image.naturalHeight <= 0
                  ) {
                    return;
                  }

                  const ratio =
                    image.naturalWidth /
                    image.naturalHeight;

                  if (
                    Number.isFinite(ratio) &&
                    ratio > 0 &&
                    Math.abs(ratio - ar) > 0.01
                  ) {
                    setAr(ratio);
                  }

                  setImageError(false);
                }}
                className="pointer-events-none block h-full w-full select-none object-fill"
              />
            ) : (
              <div className="hatch flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-2 text-mute">

                <ImageOff
                  style={{
                    width: "calc(36px / var(--z, 1))",
                    height: "calc(36px / var(--z, 1))",
                  }}
                />

                <span className="text-xs">
                  {src
                    ? "Unable to load image"
                    : "Image unavailable"}
                </span>

              </div>
            )}


            {/* Annotated image grid */}

            {annotated && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(34,211,238,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.10) 1px, transparent 1px)",

                  backgroundSize: "10% 10%",

                  boxShadow:
                    "inset 0 0 90px rgba(0,0,0,0.55)",
                }}
              />
            )}


            {/* Finding bounding boxes */}

            {showBoxes &&
              findingsWithBoxes.map((item) => {
                const {
                  finding,
                  id,
                  index,
                } = item;

                const isSelected = sameId(
                  id,
                  selectedId
                );

                const isHovered = sameId(
                  id,
                  hoveredId
                );

                const isDimmed =
                  dimmedKeySet.has(id);

                return (
                  <BoundingBox
                    key={id}
                    finding={finding}
                    number={index + 1}
                    selected={isSelected}
                    hovered={isHovered}
                    dimmed={isDimmed}
                    heat={heat}
                    onSelect={onSelect}
                    onHover={onHover}
                  />
                );
              })}

          </div>
        )}


        {/* VIEWER HUD */}

        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md border border-white/10 bg-black/55 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest text-cyan-200 backdrop-blur">

          <span className="relative flex h-2 w-2">
            <span className="ping-soft absolute inline-flex h-full w-full rounded-full bg-cyan-300" />

            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" />
          </span>

          {annotated ? "Annotated" : "Original"}
          {" · "}
          {findingsWithBoxes.length}
          {" "}
          {findingsWithBoxes.length === 1
            ? "region"
            : "regions"}

        </div>


        {/* IMAGE AVAILABILITY */}

        {(!fullRes || imageError) && (
          <div className="absolute inset-x-3 top-14 z-40 flex flex-wrap items-center gap-2 rounded-lg border border-warn/40 bg-black/75 px-3 py-2 text-xs text-amber-100 backdrop-blur sm:left-auto sm:right-3 sm:top-3 sm:max-w-xs">

            <ImageOff
              size={14}
              className="shrink-0 text-warn"
              aria-hidden="true"
            />

            <span className="min-w-0 flex-1">
              {imageError
                ? "The image could not be loaded."
                : src
                  ? "A reduced-resolution preview is being displayed."
                  : "The original image is not currently available."}
            </span>

            {onRestoreImage && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleRestore}
                />

                <Button
                  size="xs"
                  variant="outline"
                  icon={Upload}
                  onClick={() =>
                    fileRef.current?.click()
                  }
                >
                  Re-upload
                </Button>
              </>
            )}

          </div>
        )}


        {/* VIEWER INSTRUCTIONS */}

        <div className="pointer-events-none absolute bottom-3 left-3 hidden flex-col gap-1 sm:flex">

          <span className="rounded bg-black/55 px-2 py-1 font-mono text-[10px] text-slate-300 backdrop-blur">

            <Move
              size={10}
              className="mr-1 inline"
              aria-hidden="true"
            />

            Drag to pan · Ctrl+scroll to zoom · Double-click to zoom

          </span>

          <span
            ref={coordRef}
            className="w-fit rounded bg-black/55 px-2 py-0.5 font-mono text-[10px] text-cyan-200 backdrop-blur"
          >
            x — y —
          </span>

        </div>


        {/* SELECTED FINDING CARD */}

        {card && selected && (
          <div
            data-card
            className={clsx(
              "pop-in z-50 rounded-xl border bg-black/85 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md",
              card.docked
                ? "absolute inset-x-2 bottom-2"
                : "absolute"
            )}
            style={
              card.docked
                ? {
                    borderColor: selectedColor,
                  }
                : {
                    left: card.x,
                    top: card.y,
                    width: card.width,

                    borderColor: selectedColor,

                    transition: animating
                      ? "left 0.45s cubic-bezier(0.2,0.8,0.2,1), top 0.45s cubic-bezier(0.2,0.8,0.2,1)"
                      : "none",

                    boxShadow:
                      `0 0 30px -8px ${selectedColor}`,
                  }
            }
            onPointerDown={(event) =>
              event.stopPropagation()
            }
            onDoubleClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="flex items-start gap-2">

              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold text-black"
                style={{
                  background: selectedColor,
                }}
              >
                {selectedIndex + 1}
              </span>

              <div className="min-w-0 flex-1">

                <h4 className="text-sm font-semibold leading-tight">
                  {getFindingLabel(
                    selected,
                    selectedIndex
                  )}
                </h4>

                <div className="mt-1.5 flex flex-wrap items-center gap-2">

                  <SeverityBadge
                    severity={normalizeSeverity(selected.severity)}
                  />

                  {isValidScore(
                    selected.localizationScore
                  ) && (
                    <span className="font-mono text-[11px] text-slate-300">
                      {(
                        selected.localizationScore * 100
                      ).toFixed(2)}
                      % localization score
                    </span>
                  )}

                </div>

              </div>

              <button
                type="button"
                onClick={() => onSelect?.(null)}
                aria-label="Close finding card"
                className="focus-ring rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={14} aria-hidden="true" />
              </button>

            </div>


            {typeof selected.description === "string" &&
              selected.description.trim() && (
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {selected.description}
                </p>
              )}


            {typeof selected.detail === "string" &&
              selected.detail.trim() && (
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {selected.detail}
                </p>
              )}


            <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">

              <span className="font-mono text-[9px] uppercase tracking-widest text-violet-300">
                Finding #{selectedIndex + 1}
              </span>

              <div className="flex gap-1">

                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous finding"
                  className="focus-ring rounded p-1 text-slate-300 hover:bg-white/10"
                >
                  <ChevronLeft
                    size={14}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next finding"
                  className="focus-ring rounded p-1 text-slate-300 hover:bg-white/10"
                >
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                  />
                </button>

              </div>

            </div>

          </div>
        )}


        {/* EMPTY LOCALIZATION STATE */}

        {!hasFindings && ready && annotated && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">

            <span className="rounded-full border border-accent/40 bg-black/70 px-3 py-1.5 text-xs text-cyan-100 backdrop-blur">
              No findings are available for this image
            </span>

          </div>
        )}

      </div>


      {/* NUMBERED FINDING LEGEND */}

      <div
        className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2.5"
        role="group"
        aria-label="Finding legend"
      >

        <span className="hud-label mr-1">
          Legend
        </span>

        {findingsWithBoxes.length > 0 ? (
          findingsWithBoxes.map((item) => {
            const {
              finding,
              id,
              index,
            } = item;

            const active = sameId(
              id,
              selectedId
            );

            const severityColor =
              getSeverityColor(finding.severity);

            const isDimmed =
              dimmedKeySet.has(id);

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (!showBoxes) {
                    setMode("annotated");
                    setOverlays(true);
                  }

                  onSelect?.(
                    active ? null : id
                  );
                }}
                onMouseEnter={() =>
                  onHover?.(id)
                }
                onMouseLeave={() =>
                  onHover?.(null)
                }
                onFocus={() =>
                  onHover?.(id)
                }
                onBlur={() =>
                  onHover?.(null)
                }
                aria-pressed={active}
                className={clsx(
                  "focus-ring flex max-w-[11rem] items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-[11px] transition-colors",
                  active
                    ? "border-line-strong bg-surface-3 text-ink"
                    : "border-line bg-surface-2 text-mute hover:text-ink",
                  isDimmed && "opacity-40"
                )}
              >

                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-black"
                  style={{
                    background: severityColor,
                  }}
                >
                  {index + 1}
                </span>

                <span className="truncate">
                  {getFindingLabel(finding, index)}
                </span>

              </button>
            );
          })
        ) : (
          <span className="text-xs text-mute">
            No localized regions are available.
          </span>
        )}


        {/* Severity legend */}

        <span className="ml-auto hidden items-center gap-3 text-[10px] text-mute md:flex">

          {["High", "Medium", "Low"].map((severity) => (
            <span
              key={severity}
              className="flex items-center gap-1"
            >
              <span
                className="h-2 w-2 rounded-sm"
                style={{
                  background: getSeverityColor(severity),
                }}
                aria-hidden="true"
              />

              {severity}
            </span>
          ))}

        </span>

      </div>

    </div>
  );
}
