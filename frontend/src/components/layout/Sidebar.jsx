
import { useEffect, useMemo, useRef } from "react";
import clsx from "clsx";
import {
  LayoutDashboard,
  ScanSearch,
  History,
  Crosshair,
  Newspaper,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ShieldCheck,
} from "lucide-react";

import { useApp } from "../../context/AppContext.jsx";

export const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "new", label: "New Analysis", icon: ScanSearch },
  { id: "history", label: "Analysis History", icon: History },
  { id: "findings", label: "Forensic Findings", icon: Crosshair },
  { id: "context", label: "Context Verification", icon: Newspaper },
  { id: "settings", label: "Settings", icon: Settings },
];

function NavContent({
  collapsed,
  onNavigate,
  showCollapse = false,
}) {
  const {
    route,
    navigate,
    history,
    activeAnalysis,
    settings,
    setSetting,
  } = useApp();

  const historyCount = Array.isArray(history)
    ? history.length
    : 0;

  const findingsCount = Array.isArray(activeAnalysis?.findings)
    ? activeAnalysis.findings.length
    : 0;

  const getBadge = (id) => {
    if (id === "history") return historyCount;
    if (id === "findings" && activeAnalysis) return findingsCount;

    return null;
  };

  const handleNavigate = (id) => {
    navigate(id);
    onNavigate?.();
  };

  const toggleSidebar = () => {
    setSetting(
      "sidebarCollapsed",
      !settings?.sidebarCollapsed
    );
  };

  return (
    <div className="flex h-full flex-col">
      {/* Primary navigation */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-1 overflow-y-auto p-3"
      >
        <p
          className={clsx(
            "hud-label px-3 pb-2 pt-1",
            collapsed && "sr-only"
          )}
        >
          Workspace
        </p>

        {NAV_ITEMS.map((item) => {
          const active = route?.path === item.id;
          const Icon = item.icon;
          const count = getBadge(item.id);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={clsx(
                "focus-ring group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                collapsed && "justify-center px-0",
                active
                  ? "bg-accent/10 text-accent"
                  : "text-mute hover:bg-surface-2 hover:text-ink"
              )}
            >
              {/* Active route indicator */}
              {active && (
                <span
                  className="absolute -left-3 top-2 h-[calc(100%-1rem)] w-[3px] rounded-r-full bg-accent shadow-[0_0_12px_var(--accent)]"
                  aria-hidden="true"
                />
              )}

              <Icon
                size={18}
                className="shrink-0"
                aria-hidden="true"
              />

              {!collapsed && (
                <span className="min-w-0 flex-1 truncate text-left">
                  {item.label}
                </span>
              )}

              {/* Expanded sidebar count */}
              {!collapsed && count !== null && (
                <span
                  className={clsx(
                    "rounded-full px-1.5 py-px font-mono text-[10px]",
                    active
                      ? "bg-accent/20"
                      : "bg-surface-3"
                  )}
                  aria-label={`${count} ${
                    item.id === "history" ? "analyses" : "findings"
                  }`}
                >
                  {count}
                </span>
              )}

              {/* Collapsed sidebar indicator */}
              {collapsed && count !== null && count > 0 && (
                <span
                  className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-accent"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar footer */}
      <div className="space-y-3 border-t border-line p-3">
        <div
          className={clsx(
            "rounded-xl border border-accent/20 bg-accent/5 p-3",
            collapsed && "p-2"
          )}
        >
          <div
            className={clsx(
              "flex items-center gap-2",
              collapsed && "justify-center"
            )}
            title="VeriSight image forensics"
          >
            <ShieldCheck
              size={15}
              className="shrink-0 text-accent"
              aria-hidden="true"
            />

            {!collapsed && (
              <span className="hud-label !text-accent">
                VeriSight Forensics
              </span>
            )}
          </div>

          {!collapsed && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-mute">
              AI-assisted image authenticity and manipulation analysis.
            </p>
          )}
        </div>

        {/* Desktop collapse control */}
        {showCollapse && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={
              collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-expanded={!collapsed}
            className={clsx(
              "focus-ring flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-mute transition-colors hover:bg-surface-2 hover:text-ink",
              collapsed && "justify-center px-0"
            )}
          >
            {collapsed ? (
              <PanelLeftOpen
                size={17}
                aria-hidden="true"
              />
            ) : (
              <PanelLeftClose
                size={17}
                aria-hidden="true"
              />
            )}

            {!collapsed && "Collapse"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const {
    settings,
    mobileNavOpen,
    setMobileNavOpen,
  } = useApp();

  const collapsed = Boolean(settings?.sidebarCollapsed);

  const drawerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  const focusableSelector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");

  // Handle mobile drawer focus, Escape and scroll locking.
  useEffect(() => {
    if (!mobileNavOpen) {
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
      return;
    }

    previousFocusRef.current = document.activeElement;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavOpen(false);
        return;
      }

      if (event.key !== "Tab") return;

      const drawer = drawerRef.current;

      if (!drawer) return;

      const focusableElements = Array.from(
        drawer.querySelectorAll(focusableSelector)
      ).filter(
        (element) =>
          element.offsetWidth > 0 ||
          element.offsetHeight > 0 ||
          element === document.activeElement
      );

      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];

      if (event.shiftKey) {
        if (
          document.activeElement === first ||
          !drawer.contains(document.activeElement)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (
        document.activeElement === last ||
        !drawer.contains(document.activeElement)
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);

      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen, setMobileNavOpen]);

  const closeDrawer = () => {
    setMobileNavOpen(false);
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={clsx(
          "sticky top-16 z-30 hidden h-[calc(100vh-4rem)] shrink-0 border-r border-line bg-surface/70 backdrop-blur-xl transition-[width] duration-300 lg:block",
          collapsed ? "w-[76px]" : "w-64"
        )}
      >
        <NavContent
          collapsed={collapsed}
          showCollapse
        />
      </aside>

      {/* Mobile navigation drawer */}
      <div
        className={clsx(
          "fixed inset-0 z-[60] lg:hidden",
          mobileNavOpen
            ? "pointer-events-auto"
            : "pointer-events-none"
        )}
        aria-hidden={!mobileNavOpen}
        inert={!mobileNavOpen}
      >
        {/* Backdrop */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation drawer"
          className={clsx(
            "absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm transition-opacity",
            mobileNavOpen
              ? "opacity-100"
              : "opacity-0"
          )}
          onClick={closeDrawer}
        />

        {/* Drawer */}
        <aside
          ref={drawerRef}
          id="mobile-navigation"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-navigation-title"
          className={clsx(
            "absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface shadow-2xl transition-transform duration-300",
            mobileNavOpen
              ? "translate-x-0"
              : "-translate-x-full"
          )}
        >
          {/* Drawer header */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
            <span
              id="mobile-navigation-title"
              className="text-sm font-semibold"
            >
              Navigation
            </span>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeDrawer}
              aria-label="Close navigation"
              className="focus-ring rounded-lg p-2 text-mute hover:bg-surface-2 hover:text-ink"
            >
              <X
                size={18}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Drawer navigation */}
          <div className="min-h-0 flex-1">
            <NavContent
              collapsed={false}
              onNavigate={closeDrawer}
            />
          </div>
        </aside>
      </div>
    </>
  );
}
