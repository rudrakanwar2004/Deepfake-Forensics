import clsx from "clsx";
import { LayoutDashboard, ScanSearch, History, Crosshair, Newspaper, Settings, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";

export const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "new", label: "New Analysis", icon: ScanSearch },
  { id: "history", label: "Analysis History", icon: History },
  { id: "findings", label: "Forensic Findings", icon: Crosshair },
  { id: "context", label: "Context Verification", icon: Newspaper },
  { id: "settings", label: "Settings", icon: Settings },
];

function NavContent({ collapsed, onNavigate }) {
  const { route, navigate, history, activeAnalysis, settings, setSetting } = useApp();

  const badge = (id) => {
    if (id === "history") return history.length;
    if (id === "findings" && activeAnalysis) return activeAnalysis.findings.length;
    return null;
  };

  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Primary" className="flex-1 space-y-1 p-3">
        <p className={clsx("hud-label px-3 pb-2 pt-1", collapsed && "sr-only")}>Workspace</p>
        {NAV_ITEMS.map((item) => {
          const active = route.path === item.id;
          const Icon = item.icon;
          const b = badge(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigate(item.id);
                onNavigate?.();
              }}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={clsx(
                "focus-ring group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                collapsed && "justify-center px-0",
                active ? "bg-accent/10 text-accent" : "text-mute hover:bg-surface-2 hover:text-ink"
              )}
            >
              {active && <span className="absolute -left-3 top-2 h-[calc(100%-1rem)] w-[3px] rounded-r-full bg-accent shadow-[0_0_12px_var(--accent)]" aria-hidden="true" />}
              <Icon size={18} className="shrink-0" aria-hidden="true" />
              {!collapsed && <span className="flex-1 truncate text-left">{item.label}</span>}
              {!collapsed && b != null && (
                <span className={clsx("rounded-full px-1.5 py-px font-mono text-[10px]", active ? "bg-accent/20" : "bg-surface-3")}>{b}</span>
              )}
              {collapsed && b != null && <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-line p-3">
        <div className={clsx("rounded-xl border border-violet/30 bg-violet/5 p-3", collapsed && "p-2")}>
          <div className={clsx("flex items-center gap-2", collapsed && "justify-center")} title="Simulation mode">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="ping-soft absolute inline-flex h-full w-full rounded-full bg-violet" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-violet" />
            </span>
            {!collapsed && <span className="hud-label !text-violet">Simulation mode</span>}
          </div>
          {!collapsed && <p className="mt-1.5 text-[11px] leading-relaxed text-mute">All scores &amp; findings are mock data. No real AI is running.</p>}
        </div>
        {!onNavigate && (
          <button
            type="button"
            onClick={() => setSetting("sidebarCollapsed", !settings.sidebarCollapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={clsx("focus-ring flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-mute transition-colors hover:bg-surface-2 hover:text-ink", collapsed && "justify-center px-0")}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            {!collapsed && "Collapse"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const { settings, mobileNavOpen, setMobileNavOpen } = useApp();
  const collapsed = settings.sidebarCollapsed;

  return (
    <>
      {/* Desktop */}
      <aside
        className={clsx(
          "sticky top-16 z-30 hidden h-[calc(100vh-4rem)] shrink-0 border-r border-line bg-surface/70 backdrop-blur-xl transition-[width] duration-300 lg:block",
          collapsed ? "w-[76px]" : "w-64"
        )}
      >
        <NavContent collapsed={collapsed} />
      </aside>

      {/* Mobile drawer */}
      <div className={clsx("fixed inset-0 z-[60] lg:hidden", mobileNavOpen ? "pointer-events-auto" : "pointer-events-none")} aria-hidden={!mobileNavOpen}>
        <div className={clsx("absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity", mobileNavOpen ? "opacity-100" : "opacity-0")} onClick={() => setMobileNavOpen(false)} />
        <aside
          className={clsx(
            "absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface shadow-2xl transition-transform duration-300",
            mobileNavOpen ? "translate-x-0" : "-translate-x-full"
          )}
          aria-label="Navigation drawer"
        >
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            <span className="text-sm font-semibold">Navigation</span>
            <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" className="focus-ring rounded-lg p-2 text-mute hover:bg-surface-2 hover:text-ink">
              <X size={18} />
            </button>
          </div>
          <div className="h-[calc(100%-4rem)]">
            <NavContent collapsed={false} onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </aside>
      </div>
    </>
  );
}
