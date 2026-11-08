import clsx from "clsx";

const VARIANTS = {
  primary:
    "bg-accent text-on-accent hover:brightness-110 shadow-[0_0_24px_-6px_var(--accent)] border border-transparent font-semibold",
  secondary: "bg-surface-2 text-ink border border-line-strong hover:border-accent/60 hover:bg-surface-3",
  ghost: "bg-transparent text-mute hover:text-ink hover:bg-surface-2 border border-transparent",
  danger: "bg-danger/10 text-danger border border-danger/40 hover:bg-danger/20",
  outline: "bg-transparent text-accent border border-accent/50 hover:bg-accent/10",
};

const SIZES = {
  xs: "h-7 px-2 text-xs gap-1 rounded-md",
  sm: "h-9 px-3 text-sm gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-12 px-6 text-base gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg justify-center",
  "icon-sm": "h-8 w-8 rounded-md justify-center",
};

export default function Button({
  variant = "secondary",
  size = "md",
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className,
  children,
  type = "button",
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={loading || rest.disabled}
      className={clsx(
        "focus-ring inline-flex shrink-0 items-center whitespace-nowrap transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...rest}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        Icon && <Icon size={size === "lg" ? 18 : 16} aria-hidden="true" />
      )}
      {children}
      {IconRight && <IconRight size={16} aria-hidden="true" />}
    </button>
  );
}
