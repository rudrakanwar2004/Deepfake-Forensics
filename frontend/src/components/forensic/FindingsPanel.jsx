
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";

import {
  Search,
  ShieldCheck,
  SearchX,
  ListFilter,
  X,
  Crosshair,
  ChevronDown,
} from "lucide-react";

import { SeverityBadge } from "../common/Badges.jsx";
import EmptyState from "../common/EmptyState.jsx";
import Button from "../common/Button.jsx";

import { SEV_COLOR } from "./BoundingBox.jsx";


/* ---------------------------------
   Configuration
--------------------------------- */

const FILTERS = [
  "All",
  "High",
  "Medium",
  "Low",
  "Unrated",
];

const DEFAULT_COLOR = "#94a3b8";


/* ---------------------------------
   Finding helpers
--------------------------------- */

function getFindingId(finding, index) {
  if (
    finding?.id !== null &&
    finding?.id !== undefined &&
    String(finding.id).trim() !== ""
  ) {
    return String(finding.id);
  }

  return `finding-${index}`;
}


function getFindingSeverity(finding) {
  const value = String(
    finding?.severity ?? ""
  ).trim().toLowerCase();

  switch (value) {
    case "high":
      return "High";

    case "medium":
      return "Medium";

    case "low":
      return "Low";

    default:
      return "Unrated";
  }
}


function getSeverityColor(finding) {
  const severity = getFindingSeverity(finding);

  return (
    SEV_COLOR?.[severity] ||
    SEV_COLOR?.Unrated ||
    DEFAULT_COLOR
  );
}


function getFindingText(finding) {
  return [
    finding?.title,
    finding?.description,
    finding?.detail,
    finding?.type,
    finding?.severity,
  ]
    .filter(
      (value) =>
        typeof value === "string" &&
        value.trim().length > 0
    )
    .join(" ")
    .toLowerCase();
}


function getDisplayText(value, fallback = "Unavailable") {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return fallback;
  }

  return value.trim();
}


function getValidScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}


function getValidBox(box) {
  if (
    !box ||
    typeof box !== "object" ||
    Array.isArray(box)
  ) {
    return null;
  }

  const { x, y, w, h } = box;

  if (
    ![x, y, w, h].every(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value)
    ) ||
    x < 0 ||
    y < 0 ||
    w <= 0 ||
    h <= 0 ||
    x + w > 1.001 ||
    y + h > 1.001
  ) {
    return null;
  }

  return {
    x,
    y,
    w,
    h,
  };
}


function isSameId(first, second) {
  if (
    first === null ||
    first === undefined ||
    second === null ||
    second === undefined
  ) {
    return false;
  }

  return String(first) === String(second);
}


/* ---------------------------------
   Findings panel
--------------------------------- */

export default function FindingsPanel({
  findings = [],
  selectedId,
  onSelect,
  hoveredId,
  onHover,
  onDimmedChange,
  className,
}) {
  const [severity, setSeverity] = useState("All");
  const [query, setQuery] = useState("");

  const listRef = useRef(null);


  /* ---------------------------------
     Normalize findings
  --------------------------------- */

  const safeFindings = useMemo(() => {
    if (!Array.isArray(findings)) {
      return [];
    }

    return findings.filter(
      (finding) =>
        finding !== null &&
        typeof finding === "object" &&
        !Array.isArray(finding)
    );
  }, [findings]);


  /* ---------------------------------
     Finding metadata
  --------------------------------- */

  const normalizedFindings = useMemo(() => {
    return safeFindings.map((finding, index) => ({
      finding,
      index,
      id: getFindingId(finding, index),
      severity: getFindingSeverity(finding),
      searchText: getFindingText(finding),
    }));
  }, [safeFindings]);


  /* ---------------------------------
     Severity counts
  --------------------------------- */

  const counts = useMemo(() => {
    const result = {
      All: normalizedFindings.length,
      High: 0,
      Medium: 0,
      Low: 0,
      Unrated: 0,
    };

    normalizedFindings.forEach((item) => {
      result[item.severity] += 1;
    });

    return result;
  }, [normalizedFindings]);


  /* ---------------------------------
     Search and filtering
  --------------------------------- */

  const visible = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    return normalizedFindings.filter((item) => {
      const matchesSeverity =
        severity === "All" ||
        item.severity === severity;

      if (!matchesSeverity) {
        return false;
      }

      if (!searchTerm) {
        return true;
      }

      return item.searchText.includes(searchTerm);
    });
  }, [normalizedFindings, severity, query]);


  /* ---------------------------------
     Hidden findings
  --------------------------------- */

  const hiddenIds = useMemo(() => {
    const visibleIds = new Set(
      visible.map((item) => item.id)
    );

    return normalizedFindings
      .filter((item) => !visibleIds.has(item.id))
      .map((item) => item.id);
  }, [normalizedFindings, visible]);


  useEffect(() => {
    onDimmedChange?.(new Set(hiddenIds));
  }, [hiddenIds, onDimmedChange]);


  /* ---------------------------------
     Keep selected finding visible
  --------------------------------- */

  useEffect(() => {
    if (
      selectedId === null ||
      selectedId === undefined ||
      !listRef.current
    ) {
      return;
    }

    const container = listRef.current;

    const selectedElement = Array.from(
      container.querySelectorAll("[data-fid]")
    ).find(
      (element) =>
        element.dataset.fid === String(selectedId)
    );

    if (!selectedElement) {
      return;
    }

    const containerRect =
      container.getBoundingClientRect();

    const elementRect =
      selectedElement.getBoundingClientRect();

    const relativeTop =
      elementRect.top - containerRect.top;

    const relativeBottom =
      elementRect.bottom - containerRect.top;

    const isAbove = relativeTop < 0;

    const isBelow =
      relativeBottom > container.clientHeight;

    if (isAbove || isBelow) {
      container.scrollTo({
        top: container.scrollTop + relativeTop - 8,
        behavior: "smooth",
      });
    }
  }, [selectedId, visible]);


  /* ---------------------------------
     Filter controls
  --------------------------------- */

  const filtersActive =
    severity !== "All" ||
    query.trim().length > 0;


  const clearFilters = () => {
    setSeverity("All");
    setQuery("");
  };


  const handleFindingSelect = (finding, findingId) => {
    const isSelected = isSameId(
      selectedId,
      findingId
    );

    onSelect?.(
      isSelected ? null : (
        finding?.id ?? findingId
      )
    );
  };


  const handleFindingHover = (finding) => {
    onHover?.(
      finding?.id ?? null
    );
  };


  /* ---------------------------------
     Render
  --------------------------------- */

  return (
    <div
      className={clsx(
        "panel flex min-h-0 flex-col overflow-hidden",
        className
      )}
    >

      {/* HEADER AND FILTERS */}

      <div className="space-y-3 border-b border-line p-3.5">

        <div className="flex items-center gap-2">

          <ListFilter
            size={15}
            className="shrink-0 text-accent"
            aria-hidden="true"
          />

          <h2 className="text-sm font-semibold">
            Forensic findings
          </h2>

          <span className="rounded-full bg-surface-3 px-2 py-px font-mono text-[11px] text-mute">
            {visible.length}/{safeFindings.length}
          </span>

          <span className="ml-auto text-[10px] text-mute">
            {safeFindings.length === 1
              ? "1 finding"
              : `${safeFindings.length} findings`}
          </span>

        </div>


        {/* SEARCH */}

        <label className="relative block">

          <span className="sr-only">
            Search findings
          </span>

          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mute"
            aria-hidden="true"
          />

          <input
            type="search"
            value={query}
            onChange={(event) =>
              setQuery(event.target.value)
            }
            placeholder="Search findings..."
            aria-label="Search forensic findings"
            className="h-9 w-full rounded-lg border border-line bg-surface-2 pl-8 pr-8 text-sm outline-none transition-all duration-200 placeholder:text-mute focus:border-accent/60 focus:ring-2 focus:ring-accent/10"
          />

          {query.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="focus-ring absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-mute transition-colors hover:text-ink"
            >
              <X size={13} />
            </button>
          )}

        </label>


        {/* SEVERITY FILTERS */}

        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter findings by severity"
        >

          {FILTERS.map((filter) => {
            const active = severity === filter;

            const color =
              filter === "All"
                ? undefined
                : SEV_COLOR?.[filter] || DEFAULT_COLOR;

            return (
              <button
                key={filter}
                type="button"
                onClick={() => setSeverity(filter)}
                aria-pressed={active}
                className={clsx(
                  "focus-ring flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200",
                  active
                    ? "border-accent/50 bg-accent/10 text-accent shadow-sm"
                    : "border-line bg-surface-2 text-mute hover:border-line-strong hover:text-ink"
                )}
              >

                {filter !== "All" && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      background: color,
                    }}
                    aria-hidden="true"
                  />
                )}

                {filter}

                <span className="font-mono text-[10px] opacity-70">
                  {counts[filter]}
                </span>

              </button>
            );
          })}

        </div>


        {/* ACTIVE FILTER STATUS */}

        {filtersActive && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-mute">

            <span>
              Filters applied
            </span>

            <button
              type="button"
              onClick={clearFilters}
              className="focus-ring rounded font-medium text-accent transition-colors hover:underline"
            >
              Clear filters
            </button>

          </div>
        )}

      </div>


      {/* FINDINGS LIST */}

      <div
        ref={listRef}
        className="scrollbar-thin relative min-h-0 flex-1 space-y-2 overflow-y-auto p-3"
        role="list"
        aria-label="Forensic findings list"
      >

        {/* NO FINDINGS */}

        {safeFindings.length === 0 ? (

          <EmptyState
            compact
            icon={ShieldCheck}
            title="No anomalies detected"
            message="The localization model did not flag any regions in this image. This does not prove that the image is authentic."
          />

        ) : visible.length === 0 ? (

          /* NO FILTER MATCHES */

          <EmptyState
            compact
            icon={SearchX}
            title="No findings match"
            message="Try a different search term or severity filter."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            }
          />

        ) : (

          /* FINDING ITEMS */

          visible.map((item) => {
            const {
              finding,
              index,
              id: findingId,
              severity: severityValue,
            } = item;

            const number = index + 1;

            const active = isSameId(
              selectedId,
              findingId
            );

            const hovered = isSameId(
              hoveredId,
              findingId
            );

            const color =
              getSeverityColor(finding);

            const score = getValidScore(
              finding.localizationScore
            )
              ? finding.localizationScore * 100
              : null;

            const box = getValidBox(
              finding.box
            );

            const title = getDisplayText(
              finding.title,
              "Unnamed finding"
            );

            const description = getDisplayText(
              finding.description,
              ""
            );

            const detail = getDisplayText(
              finding.detail,
              ""
            );

            const detailsId =
              `finding-details-${number}-${findingId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

            return (
              <div
                key={findingId}
                role="listitem"
                data-fid={findingId}
                className="fade-up"
              >

                <button
                  type="button"
                  onClick={() =>
                    handleFindingSelect(
                      finding,
                      findingId
                    )
                  }
                  onMouseEnter={() =>
                    handleFindingHover(finding)
                  }
                  onMouseLeave={() =>
                    onHover?.(null)
                  }
                  onFocus={() =>
                    handleFindingHover(finding)
                  }
                  onBlur={() =>
                    onHover?.(null)
                  }
                  aria-expanded={active}
                  aria-controls={detailsId}
                  aria-label={`${title}, ${severityValue} severity, finding ${number}`}
                  className={clsx(
                    "focus-ring w-full rounded-xl border p-3 text-left transition-all duration-300 ease-out",
                    active
                      ? "bg-surface-3 shadow-sm"
                      : hovered
                        ? "border-line-strong bg-surface-2"
                        : "border-line bg-surface-2/60 hover:border-line-strong hover:bg-surface-2"
                  )}
                  style={
                    active
                      ? {
                          borderColor: color,
                          boxShadow: `0 0 24px -10px ${color}`,
                        }
                      : undefined
                  }
                >

                  {/* FINDING SUMMARY */}

                  <div className="flex items-start gap-3">

                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-black transition-transform duration-200"
                      style={{
                        background: color,
                        transform: active
                          ? "scale(1.08)"
                          : "scale(1)",
                      }}
                      aria-hidden="true"
                    >
                      {number}
                    </span>


                    <div className="min-w-0 flex-1">

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">

                        <h3 className="text-sm font-semibold leading-snug">
                          {title}
                        </h3>

                        <SeverityBadge
                          severity={severityValue}
                        />

                      </div>


                      {description && (
                        <p className="mt-1 text-xs leading-relaxed text-mute">
                          {description}
                        </p>
                      )}


                      {/* LOCALIZATION SCORE */}

                      {score !== null && (
                        <div className="mt-2 space-y-1">

                          <div className="flex items-center justify-between">

                            <span className="text-[10px] text-mute">
                              Localization score
                            </span>

                            <span className="font-mono text-[11px] tabular-nums text-mute">
                              {score.toFixed(2)}%
                            </span>

                          </div>

                          <div
                            className="h-1.5 overflow-hidden rounded-full bg-surface-3"
                            role="progressbar"
                            aria-label="Localization score"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Number(score.toFixed(2))}
                          >

                            <div
                              className="h-full rounded-full transition-all duration-700 ease-out"
                              style={{
                                width: `${score}%`,
                                background: color,
                              }}
                            />

                          </div>

                        </div>
                      )}

                    </div>


                    <ChevronDown
                      size={15}
                      className={clsx(
                        "mt-1 shrink-0 text-mute transition-transform duration-300",
                        active && "rotate-180"
                      )}
                      aria-hidden="true"
                    />

                  </div>


                  {/* EXPANDED DETAILS */}

                  {active && (
                    <div
                      id={detailsId}
                      className="fade-up mt-3 space-y-2.5 border-t border-line pt-3"
                    >

                      <div className="flex items-center gap-2 text-xs text-mute">

                        <Crosshair
                          size={14}
                          style={{
                            color,
                          }}
                          aria-hidden="true"
                        />

                        <span className="font-medium text-ink">
                          Detailed explanation
                        </span>

                      </div>


                      {detail ? (
                        <p className="text-xs leading-relaxed text-ink/90">
                          {detail}
                        </p>
                      ) : (
                        <p className="text-xs italic text-mute">
                          No additional explanation is available for this finding.
                        </p>
                      )}


                      {/* COORDINATES */}

                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-mute">

                        {box && (
                          <span className="flex items-center gap-1 rounded bg-surface-2 px-1.5 py-1">

                            <Crosshair
                              size={10}
                              aria-hidden="true"
                            />

                            x {box.x.toFixed(2)}
                            {" · "}
                            y {box.y.toFixed(2)}
                            {" · "}
                            w {box.w.toFixed(2)}
                            {" · "}
                            h {box.h.toFixed(2)}

                          </span>
                        )}

                        {score !== null && (
                          <span className="rounded bg-surface-2 px-1.5 py-1">
                            Localization model
                          </span>
                        )}

                      </div>

                    </div>
                  )}

                </button>

              </div>
            );
          })

        )}

      </div>

    </div>
  );
}
