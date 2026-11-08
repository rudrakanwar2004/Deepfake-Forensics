import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";

/** Minimal accessible popover: closes on outside click / Escape. `trigger` is a render-prop. */
export default function Popover({ trigger, children, align = "right", className, width = "w-72" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          className={clsx(
            "panel pop-in absolute top-full z-[70] mt-2 max-w-[calc(100vw-1.5rem)] overflow-hidden",
            width,
            align === "right" ? "right-0" : "left-0",
            className
          )}
          style={{ background: "var(--surface)" }}
        >
          {typeof children === "function" ? children({ close }) : children}
        </div>
      )}
    </div>
  );
}
