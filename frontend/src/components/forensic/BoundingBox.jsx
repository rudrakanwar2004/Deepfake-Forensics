
import clsx from "clsx";

/* ---------------------------------
   Severity colors
--------------------------------- */

export const SEV_COLOR = {
  High: "var(--danger)",
  Medium: "var(--warn)",
  Low: "var(--accent)",
  Unrated: "var(--mute)",
};

/* ---------------------------------
   Helpers
--------------------------------- */

function normalizeSeverity(severity) {
  const value = String(severity ?? "")
    .trim()
    .toLowerCase();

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

function getSeverityColor(severity) {
  return SEV_COLOR[normalizeSeverity(severity)];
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

  const validNumbers = [x, y, w, h].every(
    (value) =>
      typeof value === "number" &&
      Number.isFinite(value)
  );

  if (
    !validNumbers ||
    x < 0 ||
    y < 0 ||
    w <= 0 ||
    h <= 0 ||
    x > 1 ||
    y > 1 ||
    x + w > 1.001 ||
    y + h > 1.001
  ) {
    return null;
  }

  /*
   * Allow the small rounding tolerance used by the
   * backend, but prevent the rendered box from
   * extending outside the original image.
   */

  return {
    x,
    y,
    w: Math.min(w, 1 - x),
    h: Math.min(h, 1 - y),
  };
}

function getValidScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function getFindingTitle(finding) {
  if (
    typeof finding?.title === "string" &&
    finding.title.trim()
  ) {
    return finding.title.trim();
  }

  return "Forensic finding";
}

function getFindingNumber(number) {
  if (
    typeof number === "number" &&
    Number.isFinite(number)
  ) {
    return number;
  }

  if (
    typeof number === "string" &&
    number.trim()
  ) {
    return number.trim();
  }

  return "–";
}

function getFindingId(finding) {
  if (
    finding?.id === null ||
    finding?.id === undefined ||
    finding?.id === ""
  ) {
    return null;
  }

  return finding.id;
}

/* ---------------------------------
   Corner bracket
--------------------------------- */

function CornerBracket({ position, color }) {
  return (
    <span
      aria-hidden="true"
      className="box-pulse pointer-events-none absolute"
      style={{
        ...position,

        width: "calc(14px / var(--z, 1))",
        height: "calc(14px / var(--z, 1))",

        borderStyle: "solid",
        borderColor: color,

        borderWidth: 0,

        borderLeftWidth:
          position.left !== undefined
            ? "calc(3px / var(--z, 1))"
            : 0,

        borderRightWidth:
          position.right !== undefined
            ? "calc(3px / var(--z, 1))"
            : 0,

        borderTopWidth:
          position.top !== undefined
            ? "calc(3px / var(--z, 1))"
            : 0,

        borderBottomWidth:
          position.bottom !== undefined
            ? "calc(3px / var(--z, 1))"
            : 0,

        margin: "calc(-4px / var(--z, 1))",
      }}
    />
  );
}

/* ---------------------------------
   Bounding box
--------------------------------- */

/**
 * Displays a CoCoGlide localisation finding over
 * the original image inside ForensicCanvas.
 *
 * Expected finding structure:
 *
 * {
 *   id: "finding-1",
 *   title: "Potentially manipulated region",
 *   severity: "High",
 *   localizationScore: 0.92,
 *   box: {
 *     x: 0.2,
 *     y: 0.3,
 *     w: 0.25,
 *     h: 0.2
 *   }
 * }
 *
 * Coordinates must be normalized between 0 and 1
 * relative to the original image dimensions.
 *
 * The parent image container must define --z
 * as its current zoom factor.
 */

export default function BoundingBox({
  finding,
  number,

  selected = false,
  hovered = false,
  dimmed = false,

  heat = false,

  onSelect,
  onHover,
}) {
  /* ---------------------------------
     Validate finding
  --------------------------------- */

  if (
    !finding ||
    typeof finding !== "object" ||
    Array.isArray(finding)
  ) {
    return null;
  }

  const box = getValidBox(finding.box);

  if (!box) {
    return null;
  }

  const { x, y, w, h } = box;

  const findingId = getFindingId(finding);

  const canSelect =
    findingId !== null &&
    typeof onSelect === "function";

  /* ---------------------------------
     Finding information
  --------------------------------- */

  const color = getSeverityColor(
    finding.severity
  );

  const severity = normalizeSeverity(
    finding.severity
  );

  const title = getFindingTitle(finding);

  const displayNumber = getFindingNumber(number);

  const localizationScore = getValidScore(
    finding.localizationScore
  )
    ? finding.localizationScore
    : null;

  const emphasised = selected || hovered;

  const mix = (percentage) =>
    `color-mix(in srgb, ${color} ${percentage}%, transparent)`;

  /* ---------------------------------
     Interaction
  --------------------------------- */

  const handleSelect = (event) => {
    event.stopPropagation();

    if (!canSelect) return;

    onSelect(findingId);
  };

  const handleMouseEnter = () => {
    if (findingId !== null) {
      onHover?.(findingId);
    }
  };

  const handleMouseLeave = () => {
    if (findingId !== null) {
      onHover?.(null);
    }
  };

  const handleFocus = () => {
    if (findingId !== null) {
      onHover?.(findingId);
    }
  };

  const handleBlur = () => {
    if (findingId !== null) {
      onHover?.(null);
    }
  };

  /* ---------------------------------
     Accessibility
  --------------------------------- */

  const accessibilityLabel = [
    `Finding ${displayNumber}: ${title}.`,
    `${severity} severity.`,

    localizationScore !== null
      ? `Localization score: ${(localizationScore * 100).toFixed(2)} percent.`
      : "Localization score unavailable.",

    selected
      ? "Currently selected."
      : canSelect
        ? "Press Enter or Space to select."
        : "Selection unavailable because this finding has no identifier.",
  ].join(" ");

  /* ---------------------------------
     Corner positions
  --------------------------------- */

  const corners = [
    {
      key: "top-left",
      position: {
        left: 0,
        top: 0,
      },
    },
    {
      key: "top-right",
      position: {
        right: 0,
        top: 0,
      },
    },
    {
      key: "bottom-left",
      position: {
        left: 0,
        bottom: 0,
      },
    },
    {
      key: "bottom-right",
      position: {
        right: 0,
        bottom: 0,
      },
    },
  ];

  /* ---------------------------------
     Render
  --------------------------------- */

  return (
    <button
      type="button"
      data-box
      disabled={!canSelect}
      aria-pressed={selected}
      aria-label={accessibilityLabel}
      aria-disabled={!canSelect}
      title={`${displayNumber}. ${title} (${severity})`}

      onClick={handleSelect}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}

      className={clsx(
        "absolute appearance-none p-0 text-left",
        "cursor-pointer outline-none",
        "transition-[opacity,background-color,box-shadow] duration-200",
        "focus-visible:ring-2 focus-visible:ring-white/80",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-black/50",
        "disabled:cursor-default",
        dimmed && !selected && "opacity-35"
      )}

      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,

        width: `${w * 100}%`,
        height: `${h * 100}%`,

        border: `calc(${
          selected
            ? 2.5
            : emphasised
              ? 2
              : 1.5
        }px / var(--z, 1)) ${
          selected ? "solid" : "dashed"
        } ${color}`,

        borderRadius: "calc(3px / var(--z, 1))",

        background: selected
          ? mix(18)
          : emphasised
            ? mix(12)
            : mix(5),

        boxShadow: selected
          ? `
              0 0 calc(26px / var(--z, 1)) ${mix(75)},
              inset 0 0 calc(22px / var(--z, 1)) ${mix(30)}
            `
          : emphasised
            ? `0 0 calc(14px / var(--z, 1)) ${mix(55)}`
            : "none",

        zIndex: selected
          ? 30
          : emphasised
            ? 20
            : 10,
      }}
    >
      {/* ---------------------------------
          Heat visualization
      --------------------------------- */}

      {heat && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -z-10"
          style={{
            inset: "-45%",

            background: `radial-gradient(
              closest-side,
              ${mix(selected ? 55 : 32)},
              transparent
            )`,

            mixBlendMode: "screen",
          }}
        />
      )}

      {/* ---------------------------------
          Selected corner brackets
      --------------------------------- */}

      {selected &&
        corners.map(({ key, position }) => (
          <CornerBracket
            key={key}
            position={position}
            color={color}
          />
        ))}

      {/* ---------------------------------
          Finding number badge
      --------------------------------- */}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 flex items-center gap-1 whitespace-nowrap font-mono font-bold text-black"
        style={{
          bottom: "100%",

          marginBottom:
            "calc(-1px / var(--z, 1))",

          transformOrigin: "0 100%",

          transform:
            "scale(calc(1 / var(--z, 1)))",

          background: color,

          padding: "2px 7px",

          fontSize: 11,
          lineHeight: "16px",

          borderRadius: "5px 5px 5px 0",

          boxShadow: selected
            ? `0 0 12px ${color}`
            : "none",
        }}
      >
        {displayNumber}

        {selected && (
          <span className="max-w-[180px] truncate font-sans font-semibold">
            · {title}
          </span>
        )}
      </span>
    </button>
  );
}
