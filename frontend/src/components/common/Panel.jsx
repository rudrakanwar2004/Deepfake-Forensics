import clsx from "clsx";

export function Panel({ className, children, ...rest }) {
  return (
    <section className={clsx("panel", className)} {...rest}>
      {children}
    </section>
  );
}

export function PanelHeader({ icon: Icon, title, subtitle, actions, className }) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5", className)}>
      {Icon && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
          <Icon size={16} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="truncate text-xs text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="fade-up mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="hud-label mb-2 text-accent">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-mute sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
