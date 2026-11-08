import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import clsx from "clsx";
import { useApp } from "../../context/AppContext.jsx";

const STYLES = {
  success: { icon: CheckCircle2, color: "text-accent", ring: "border-accent/40" },
  error: { icon: AlertCircle, color: "text-danger", ring: "border-danger/40" },
  info: { icon: Info, color: "text-violet", ring: "border-violet/40" },
};

export default function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const s = STYLES[t.type] || STYLES.info;
        const Icon = s.icon;
        return (
          <div key={t.id} role="status" className={clsx("panel pop-in pointer-events-auto flex items-start gap-3 p-3.5", s.ring)} style={{ background: "var(--surface)" }}>
            <Icon size={18} className={clsx("mt-0.5 shrink-0", s.color)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.message && <p className="mt-0.5 break-words text-xs text-mute">{t.message}</p>}
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action.onClick();
                    dismissToast(t.id);
                  }}
                  className="focus-ring mt-1.5 rounded text-xs font-semibold text-accent hover:underline"
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification" className="focus-ring rounded p-1 text-mute hover:text-ink">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
