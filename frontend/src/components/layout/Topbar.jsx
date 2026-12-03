
import { useEffect, useRef } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Info,
  X,
} from "lucide-react";
import clsx from "clsx";

import { useApp } from "../../context/AppContext.jsx";

const STYLES = {
  success: {
    icon: CheckCircle2,
    color: "text-accent",
    ring: "border-accent/40",
    label: "Success",
  },
  error: {
    icon: AlertCircle,
    color: "text-danger",
    ring: "border-danger/40",
    label: "Error",
  },
  info: {
    icon: Info,
    color: "text-violet",
    ring: "border-violet/40",
    label: "Information",
  },
};

export default function ToastHost() {
  const { toasts = [], dismissToast } = useApp();

  const firstToastRef = useRef(null);

  const visibleToasts = Array.isArray(toasts)
    ? toasts.filter(
        (toast) =>
          toast &&
          toast.id != null &&
          String(toast.id).trim() !== ""
      )
    : [];

  // Focus the newest toast only when the notification list
  // transitions from empty to populated.
  useEffect(() => {
    if (visibleToasts.length === 0) return;

    // Do not steal focus from the user's current interaction.
    // Notifications are announced through their live regions.
  }, [visibleToasts.length]);

  const handleDismiss = (id) => {
    if (typeof dismissToast === "function") {
      dismissToast(id);
    }
  };

  const handleAction = (toast) => {
    const action = toast.action;

    if (
      !action ||
      typeof action.onClick !== "function"
    ) {
      return;
    }

    try {
      action.onClick();
    } catch (error) {
      console.error("Toast action failed:", error);
    } finally {
      handleDismiss(toast.id);
    }
  };

  if (visibleToasts.length === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      aria-label="Notifications"
    >
      {visibleToasts.map((toast, index) => {
        const style = STYLES[toast.type] || STYLES.info;
        const Icon = style.icon;

        const title =
          typeof toast.title === "string" && toast.title.trim()
            ? toast.title
            : "Notification";

        const message =
          typeof toast.message === "string"
            ? toast.message
            : "";

        const actionLabel =
          typeof toast.action?.label === "string"
            ? toast.action.label.trim()
            : "";

        const hasAction =
          actionLabel.length > 0 &&
          typeof toast.action?.onClick === "function";

        const isError = toast.type === "error";

        return (
          <div
            key={toast.id}
            ref={index === 0 ? firstToastRef : null}
            role={isError ? "alert" : "status"}
            aria-live={isError ? "assertive" : "polite"}
            aria-atomic="true"
            className={clsx(
              "panel pop-in pointer-events-auto flex items-start gap-3 border p-3.5",
              style.ring
            )}
            style={{
              background: "var(--surface)",
            }}
          >
            {/* Notification type icon */}
            <Icon
              size={18}
              className={clsx(
                "mt-0.5 shrink-0",
                style.color
              )}
              aria-hidden="true"
            />

            {/* Notification content */}
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold">
                {title}
              </p>

              {message && (
                <p className="mt-0.5 break-words text-xs leading-relaxed text-mute">
                  {message}
                </p>
              )}

              {/* Optional notification action */}
              {hasAction && (
                <button
                  type="button"
                  onClick={() => handleAction(toast)}
                  className="focus-ring mt-1.5 rounded text-xs font-semibold text-accent hover:underline"
                >
                  {actionLabel}
                </button>
              )}
            </div>

            {/* Dismiss notification */}
            <button
              type="button"
              onClick={() => handleDismiss(toast.id)}
              aria-label={`Dismiss notification: ${title}`}
              className="focus-ring shrink-0 rounded p-1 text-mute transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X
                size={14}
                aria-hidden="true"
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}
