import clsx from "clsx";

export default function EmptyState({ icon: Icon, title, message, action, className, compact = false }) {
  return (
    <div className={clsx("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-14", className)}>
      {Icon && (
        <div className="relative mb-4">
          <span className="absolute inset-0 rounded-2xl bg-accent/10 blur-xl" aria-hidden="true" />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-line-strong bg-surface-2 text-accent">
            <Icon size={26} />
          </span>
        </div>
      )}
      <h3 className="text-base font-semibold">{title}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-mute">{message}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
