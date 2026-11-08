import clsx from "clsx";
import { TONE_CLASSES } from "../../utils/scoreUtils.js";

export const SEVERITY_TONE = { High: "danger", Medium: "warn", Low: "accent" };

export function Badge({ tone = "mute", icon: Icon, children, className, title }) {
  const t = TONE_CLASSES[tone] || TONE_CLASSES.mute;
  return (
    <span
      title={title}
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
        t.bg,
        t.border,
        t.text,
        className
      )}
    >
      {Icon && <Icon size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  return (
    <Badge tone={SEVERITY_TONE[severity] || "mute"}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {severity}
    </Badge>
  );
}

/** Marks data that is fictional / simulated. */
export function SimTag({ children = "Simulated", className }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded border border-violet/40 bg-violet/10 px-1.5 py-px font-mono text-[9px] font-semibold uppercase tracking-widest text-violet",
        className
      )}
    >
      {children}
    </span>
  );
}

/** Marks data read from the real image file. */
export function FileTag({ children = "File data", className }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/10 px-1.5 py-px font-mono text-[9px] font-semibold uppercase tracking-widest text-accent",
        className
      )}
    >
      {children}
    </span>
  );
}
