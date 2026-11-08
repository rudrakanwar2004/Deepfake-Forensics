import clsx from "clsx";

export default function Tabs({ tabs, value, onChange, className, ariaLabel = "Sections" }) {
  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    if (e.key === "ArrowRight") onChange(tabs[(i + 1) % tabs.length].id);
    if (e.key === "ArrowLeft") onChange(tabs[(i - 1 + tabs.length) % tabs.length].id);
  };
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={clsx("scrollbar-thin flex gap-1 overflow-x-auto border-b border-line px-1", className)}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={clsx(
              "focus-ring relative flex shrink-0 items-center gap-2 px-3.5 py-3 text-sm font-medium transition-colors",
              active ? "text-accent" : "text-mute hover:text-ink"
            )}
          >
            {Icon && <Icon size={15} aria-hidden="true" />}
            {t.label}
            {t.badge != null && (
              <span className={clsx("rounded-full px-1.5 py-px font-mono text-[10px]", active ? "bg-accent/15 text-accent" : "bg-surface-3 text-mute")}>
                {t.badge}
              </span>
            )}
            {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />}
          </button>
        );
      })}
    </div>
  );
}
