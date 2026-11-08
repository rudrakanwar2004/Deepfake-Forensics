import { useState } from "react";
import { Menu, Search, Sun, Moon, Bell, ChevronRight, Settings, Keyboard, Info, ShieldCheck, Check, UserRound, Command } from "lucide-react";
import clsx from "clsx";
import { useApp } from "../../context/AppContext.jsx";
import { timeAgo } from "../../utils/imageUtils.js";
import { NAV_ITEMS } from "./Sidebar.jsx";
import Popover from "../common/Popover.jsx";
import Modal from "../common/Modal.jsx";
import Button from "../common/Button.jsx";

function Logo() {
  return (
    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-accent/10 text-accent shadow-[0_0_20px_-4px_var(--accent)]">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3 4 6v5.5c0 4.6 3.2 8.2 8 9.5 4.8-1.3 8-4.9 8-9.5V6l-8-3Z" />
        <circle cx="12" cy="11" r="3" />
        <path d="M12 8v-1.5M12 15.5V14M9 11H7.5M16.5 11H15" />
      </svg>
    </span>
  );
}

const SHORTCUTS = [
  ["Ctrl / ⌘ + K", "Open command palette"],
  ["+ / −", "Zoom canvas in / out (canvas focused)"],
  ["0", "Fit image to screen"],
  ["[ / ]", "Previous / next finding"],
  ["O", "Toggle anomaly overlays"],
  ["Arrow keys", "Pan the image"],
  ["Esc", "Deselect finding / close dialogs"],
  ["Ctrl + scroll", "Zoom at cursor"],
];

export default function Topbar() {
  const { route, navigate, settings, setSetting, setMobileNavOpen, setPaletteOpen, notifications, markNotificationsRead, activeAnalysis } = useApp();
  const [modal, setModal] = useState(null);
  const unread = notifications.filter((n) => !n.read).length;
  const page = NAV_ITEMS.find((n) => n.id === route.path) || NAV_ITEMS[0];
  const dark = settings.theme === "dark";
  const toggleTheme = () => setSetting("theme", dark ? "light" : "dark");

  const crumbs = [{ label: "VERITAS Lab", go: "overview" }, { label: page.label, go: page.id }];
  if (["new", "findings", "context"].includes(route.path) && activeAnalysis) crumbs.push({ label: activeAnalysis.fileName });

  return (
    <>
    <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-line bg-bg/75 px-3 backdrop-blur-xl sm:gap-3 sm:px-5">
      <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation" className="focus-ring rounded-lg p-2 text-mute hover:bg-surface-2 hover:text-ink lg:hidden">
        <Menu size={20} />
      </button>

      <button type="button" onClick={() => navigate("overview")} className="focus-ring flex items-center gap-2.5 rounded-lg" aria-label="VERITAS Lab — go to overview">
        <Logo />
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-semibold tracking-tight">VERITAS Lab</span>
          <span className="hud-label block !text-[9px]">Visual forensics · prototype</span>
        </span>
      </button>

      <nav aria-label="Breadcrumb" className="ml-2 hidden min-w-0 items-center gap-1.5 border-l border-line pl-4 text-sm md:flex">
        {crumbs.map((c, i) => (
          <span key={c.label + i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <ChevronRight size={13} className="shrink-0 text-mute" aria-hidden="true" />}
            {c.go && i < crumbs.length - 1 ? (
              <button type="button" onClick={() => navigate(c.go)} className="focus-ring truncate rounded text-mute transition-colors hover:text-ink">
                {c.label}
              </button>
            ) : (
              <span className={clsx("truncate", i === crumbs.length - 1 ? "font-medium text-ink" : "text-mute")} aria-current={i === crumbs.length - 1 ? "page" : undefined}>
                {c.label}
              </span>
            )}
          </span>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="focus-ring hidden h-9 w-56 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-sm text-mute transition-colors hover:border-line-strong hover:text-ink lg:flex xl:w-72"
        >
          <Search size={15} aria-hidden="true" />
          <span className="flex-1 text-left">Search or jump to…</span>
          <kbd className="flex items-center gap-0.5 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px]">
            <Command size={10} />K
          </kbd>
        </button>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Search" onClick={() => setPaletteOpen(true)}>
          <Search size={18} />
        </Button>

        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </Button>

        <Popover
          width="w-80"
          trigger={({ toggle, open }) => (
            <Button variant="ghost" size="icon" onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} className="relative">
              <Bell size={18} />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-[9px] font-bold text-white">{unread}</span>
              )}
            </Button>
          )}
        >
          {({ close }) => (
            <div>
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold">Notifications</h2>
                <button type="button" onClick={markNotificationsRead} disabled={!unread} className="focus-ring flex items-center gap-1 rounded text-xs text-accent disabled:text-mute">
                  <Check size={12} /> Mark all read
                </button>
              </div>
              <ul className="scrollbar-thin max-h-80 overflow-y-auto">
                {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-mute">You're all caught up.</li>}
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationsRead();
                        navigate("history");
                        close();
                      }}
                      className="focus-ring flex w-full gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-2"
                    >
                      <span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-line-strong" : "bg-accent")} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{n.title}</span>
                        <span className="block text-xs text-mute">{n.body}</span>
                        <span className="mt-1 block font-mono text-[10px] text-mute">{timeAgo(n.at)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Popover>

        <Popover
          width="w-64"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-label="Profile menu"
              aria-expanded={open}
              className="focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-violet/50 bg-gradient-to-br from-violet/30 to-accent/20 text-xs font-bold text-ink transition-transform hover:scale-105"
            >
              AR
            </button>
          )}
        >
          {({ close }) => (
            <div>
              <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-violet/50 bg-violet/15 text-sm font-bold">AR</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">Alex Rivera</p>
                  <p className="truncate text-xs text-mute">Demo analyst · no account</p>
                </div>
              </div>
              <ul className="p-1.5 text-sm">
                {[
                  { icon: Settings, label: "Settings", run: () => navigate("settings") },
                  { icon: dark ? Sun : Moon, label: dark ? "Switch to light theme" : "Switch to dark theme", run: toggleTheme },
                  { icon: Keyboard, label: "Keyboard shortcuts", run: () => setModal("keys") },
                  { icon: Info, label: "About this prototype", run: () => setModal("about") },
                ].map((it) => (
                  <li key={it.label}>
                    <button
                      type="button"
                      onClick={() => {
                        it.run();
                        close();
                      }}
                      className="focus-ring flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-mute transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      <it.icon size={16} aria-hidden="true" /> {it.label}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[11px] text-mute">
                <UserRound size={12} /> Profile is a UI mock-up — no authentication.
              </p>
            </div>
          )}
        </Popover>
      </div>

    </header>
      <Modal open={modal === "about"} onClose={() => setModal(null)} icon={ShieldCheck} title="About VERITAS Lab" description="A front-end prototype of an AI deepfake detection & visual forensics dashboard.">
        <ul className="space-y-2 text-sm text-mute">
          <li>• Frontend only — no backend, database, authentication or external APIs.</li>
          <li>• <span className="text-ink">No real AI</span>: scores, findings, bounding boxes and explanations are pre-written or procedurally generated mock data.</li>
          <li>• Results are demonstration content and are <span className="text-ink">not forensic evidence</span>.</li>
          <li>• Uploaded images never leave your browser. History &amp; settings live in localStorage.</li>
          <li>• Publishers, headlines and people in context checks are entirely fictional.</li>
        </ul>
      </Modal>
      <Modal open={modal === "keys"} onClose={() => setModal(null)} icon={Keyboard} title="Keyboard shortcuts">
        <ul className="divide-y divide-line text-sm">
          {SHORTCUTS.map(([k, d]) => (
            <li key={k} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-mute">{d}</span>
              <kbd className="rounded border border-line-strong bg-surface-2 px-2 py-0.5 font-mono text-xs">{k}</kbd>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
