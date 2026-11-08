import clsx from "clsx";

export const SEV_COLOR = {
  High: "var(--danger)",
  Medium: "var(--warn)",
  Low: "var(--accent)",
};

/**
 * One anomaly box. Position/size use NORMALISED coordinates (0–1) rendered as percentages of the
 * image element, so boxes stay glued to the pixels at any container size or zoom level.
 * The parent sets the CSS variable `--z` (current zoom) so borders, glow and labels keep a
 * constant on-screen size while the image scales.
 */
export default function BoundingBox({ finding, number, selected, hovered, dimmed, heat, onSelect, onHover }) {
  const color = SEV_COLOR[finding.severity] || SEV_COLOR.Low;
  const { x, y, w, h } = finding.box;
  const emphasised = selected || hovered;
  const mix = (pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

  return (
    <div
      data-box
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`Finding ${number}: ${finding.title}. ${finding.severity} severity, ${finding.confidence}% simulated confidence.`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(finding.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onSelect(finding.id);
        }
      }}
      onMouseEnter={() => onHover?.(finding.id)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(finding.id)}
      onBlur={() => onHover?.(null)}
      className={clsx("absolute cursor-pointer outline-none transition-[opacity,background-color,box-shadow] duration-200", dimmed && !selected && "opacity-35")}
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: `${w * 100}%`,
        height: `${h * 100}%`,
        border: `calc(${selected ? 2.5 : emphasised ? 2 : 1.5}px / var(--z)) ${selected ? "solid" : "dashed"} ${color}`,
        borderRadius: "calc(3px / var(--z))",
        background: selected ? mix(18) : emphasised ? mix(12) : mix(5),
        boxShadow: selected
          ? `0 0 calc(26px / var(--z)) ${mix(75)}, inset 0 0 calc(22px / var(--z)) ${mix(30)}`
          : emphasised
            ? `0 0 calc(14px / var(--z)) ${mix(55)}`
            : "none",
        zIndex: selected ? 30 : emphasised ? 20 : 10,
      }}
    >
      {heat && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -z-10"
          style={{
            inset: "-45%",
            background: `radial-gradient(closest-side, ${mix(selected ? 55 : 32)}, transparent)`,
            mixBlendMode: "screen",
          }}
        />
      )}

      {/* Corner brackets (selected) */}
      {selected &&
        [
          { pos: { left: 0, top: 0 }, sides: ["Left", "Top"] },
          { pos: { right: 0, top: 0 }, sides: ["Right", "Top"] },
          { pos: { left: 0, bottom: 0 }, sides: ["Left", "Bottom"] },
          { pos: { right: 0, bottom: 0 }, sides: ["Right", "Bottom"] },
        ].map(({ pos, sides }) => (
          <span
            key={sides.join("")}
            aria-hidden="true"
            className="box-pulse pointer-events-none absolute"
            style={{
              ...pos,
              width: "calc(14px / var(--z))",
              height: "calc(14px / var(--z))",
              borderStyle: "solid",
              borderColor: color,
              borderWidth: 0,
              ...Object.fromEntries(sides.map((sd) => [`border${sd}Width`, "calc(3px / var(--z))"])),
              margin: "calc(-4px / var(--z))",
            }}
          />
        ))}

      {/* Number badge — counter-scaled so it stays readable at any zoom */}
      <span
        className="pointer-events-none absolute left-0 flex items-center gap-1 whitespace-nowrap font-mono font-bold text-black"
        style={{
          bottom: "100%",
          marginBottom: "calc(-1px / var(--z))",
          transformOrigin: "0 100%",
          transform: "scale(calc(1 / var(--z)))",
          background: color,
          padding: "2px 7px",
          fontSize: 11,
          lineHeight: "16px",
          borderRadius: "5px 5px 5px 0",
          boxShadow: selected ? `0 0 12px ${color}` : "none",
        }}
      >
        {number}
        {selected && <span className="max-w-[180px] truncate font-sans font-semibold">· {finding.title}</span>}
      </span>
    </div>
  );
}
