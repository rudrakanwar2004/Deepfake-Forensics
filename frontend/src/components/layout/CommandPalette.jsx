import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Search, CornerDownLeft, Sun, Zap, Plus, FileImage } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";
import { CATEGORIES } from "../../data/mockAnalyses.js";
import { NAV_ITEMS } from "./Sidebar.jsx";

export default function CommandPalette() {
  const { paletteOpen, setPaletteOpen, navigate, history, openAnalysis, settings, setSetting, toast } = useApp();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (paletteOpen) {
      setQuery("");
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const items = useMemo(() => {
    const close = () => setPaletteOpen(false);
    const all = [
      { group: "Actions", icon: Plus, label: "Start new analysis", hint: "Upload or pick a sample", run: () => navigate("new") },
      {
        group: "Actions",
        icon: Sun,
        label: `Switch to ${settings.theme === "dark" ? "light" : "dark"} theme`,
        run: () => setSetting("theme", settings.theme === "dark" ? "light" : "dark"),
      },
      {
        group: "Actions",
        icon: Zap,
        label: settings.animations ? "Turn animations off" : "Turn animations on",
        run: () => {
          setSetting("animations", !settings.animations);
          toast({ type: "info", title: settings.animations ? "Animations off" : "Animations on" });
        },
      },
      ...NAV_ITEMS.map((n) => ({ group: "Go to", icon: n.icon, label: n.label, run: () => navigate(n.id) })),
      ...history.map((h) => ({
        group: "Analyses",
        icon: FileImage,
        label: h.fileName,
        hint: `${CATEGORIES[h.category].label} · ${h.scores.real}% real`,
        run: () => openAnalysis(h.id),
      })),
    ];
    const q = query.trim().toLowerCase();
    const filtered = q ? all.filter((i) => `${i.label} ${i.hint || ""} ${i.group}`.toLowerCase().includes(q)) : all.filter((i) => i.group !== "Analyses").concat(all.filter((i) => i.group === "Analyses").slice(0, 4));
    return filtered.map((i) => ({
      ...i,
      run: () => {
        close();
        i.run();
      },
    }));
  }, [query, history, navigate, openAnalysis, settings, setSetting, setPaletteOpen, toast]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!paletteOpen) return null;

  const onKeyDown = (e) => {
    if (e.key === "Escape") setPaletteOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[index]?.run();
    }
  };

  let lastGroup = null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="panel pop-in relative w-full max-w-xl overflow-hidden" style={{ background: "var(--surface)" }}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={17} className="text-mute" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, analyses and actions…"
            aria-label="Search commands"
            className="h-14 flex-1 bg-transparent text-sm outline-none placeholder:text-mute"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-mute">ESC</kbd>
        </div>
        <ul ref={listRef} className="scrollbar-thin max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-mute">No results for “{query}”.</li>}
          {items.map((it, i) => {
            const header = it.group !== lastGroup;
            lastGroup = it.group;
            const Icon = it.icon;
            return (
              <li key={`${it.group}-${it.label}-${i}`} role="presentation">
                {header && <p className="hud-label px-3 pb-1 pt-3">{it.group}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  data-idx={i}
                  onClick={it.run}
                  onMouseMove={() => setIndex(i)}
                  className={clsx("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors", i === index ? "bg-accent/10 text-accent" : "text-ink")}
                >
                  <Icon size={16} className="shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.hint && <span className="hidden truncate text-xs text-mute sm:block">{it.hint}</span>}
                  {i === index && <CornerDownLeft size={13} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
