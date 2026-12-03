
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import clsx from "clsx";

import { useApp } from "../../context/AppContext.jsx";

const STYLES = {
  success: {
    icon: CheckCircle2,
    color: "text-accent",
    ring: "border-accent/40",
  },
  error: {
    icon: AlertCircle,
    color: "text-danger",
    ring: "border-danger/40",
  },
  info: {
    icon: Info,
    color: "text-violet",
    ring: "border-violet/40",
  },
};

export default function ToastHost() {
  const { toasts = [], dismissToast } = useApp();

  const visibleToasts = Array.isArray(toasts)
    ? toasts.filter((toast) => toast && toast.id != null)
    : [];

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
      aria-label="Notifications"
    >
      {visibleToasts.map((toast) => {
        const style = STYLES[toast.type] || STYLES.info;
        const Icon = style.icon;

        const title = toast.title || "Notification";
        const message = toast.message;

        return (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className={clsx(
              "panel pop-in pointer-events-auto flex items-start gap-3 p-3.5",
              style.ring
            )}
            style={{ background: "var(--surface)" }}
          >
            {/* Notification type icon */}
            <Icon
              size={18}
              className={clsx("mt-0.5 shrink-0", style.color)}
              aria-hidden="true"
            />

            {/* Notification content */}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold break-words">
                {title}
              </p>

              {message && (
                <p className="mt-0.5 break-words text-xs leading-relaxed text-mute">
                  {message}
                </p>
              )}

              {/* Optional notification action */}
              {toast.action &&
                typeof toast.action.onClick === "function" && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        toast.action.onClick();
                      } finally {
                        dismissToast(toast.id);
                      }
                    }}
                    className="focus-ring mt-1.5 rounded text-xs font-semibold text-accent hover:underline"
                  >
                    {toast.action.label}
                  </button>
                )}
            </div>

            {/* Dismiss notification */}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="focus-ring shrink-0 rounded p-1 text-mute transition-colors hover:text-ink"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
