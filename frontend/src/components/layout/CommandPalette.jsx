
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  Search,
  CornerDownLeft,
  Sun,
  Zap,
  Plus,
  FileImage,
} from "lucide-react";

import { useApp } from "../../context/AppContext.jsx";
import { NAV_ITEMS } from "./Sidebar.jsx";

export default function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    navigate,
    history,
    openAnalysis,
    settings,
    setSetting,
    toast,
  } = useApp();

  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const inputRef = useRef(null);
  const listRef = useRef(null);

  const analyses = Array.isArray(history) ? history : [];

  const theme = settings?.theme ?? "dark";
  const animationsEnabled = Boolean(settings?.animations);

  // Focus the search field whenever the palette opens.
  useEffect(() => {
    if (!paletteOpen) return;

    setQuery("");
    setIndex(0);

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    return () => window.clearTimeout(timer);
  }, [paletteOpen]);

  // Build and filter available commands.
  const items = useMemo(() => {
    const closePalette = () => setPaletteOpen(false);

    const all = [
      {
        id: "action-new-analysis",
        group: "Actions",
        icon: Plus,
        label: "Start new analysis",
        hint: "Upload an image",
        run: () => navigate("new"),
      },
      {
        id: "action-theme",
        group: "Actions",
        icon: Sun,
        label: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
        hint: "Change appearance",
        run: () => {
          setSetting("theme", theme === "dark" ? "light" : "dark");
        },
      },
      {
        id: "action-animations",
        group: "Actions",
        icon: Zap,
        label: animationsEnabled
          ? "Turn animations off"
          : "Turn animations on",
        hint: "Change interface behavior",
        run: () => {
          setSetting("animations", !animationsEnabled);

          toast?.({
            type: "info",
            title: animationsEnabled
              ? "Animations off"
              : "Animations on",
          });
        },
      },

      // Application navigation.
      ...NAV_ITEMS.map((item) => ({
        id: `navigation-${item.id}`,
        group: "Go to",
        icon: item.icon,
        label: item.label,
        hint: "Navigate to section",
        run: () => navigate(item.id),
      })),

      // Saved analysis records.
      ...analyses
        .filter(
          (analysis) =>
            analysis &&
            analysis.id != null &&
            String(analysis.id).trim() !== ""
        )
        .map((analysis) => ({
          id: `analysis-${String(analysis.id)}`,
          group: "Analyses",
          icon: FileImage,
          label: analysis.fileName || "Untitled image analysis",
          hint: "Open saved analysis",
          run: () => openAnalysis(analysis.id),
        })),
    ];

    const normalizedQuery = query.trim().toLowerCase();

    let filtered;

    if (normalizedQuery) {
      filtered = all.filter((item) =>
        `${item.label} ${item.hint || ""} ${item.group}`
          .toLowerCase()
          .includes(normalizedQuery)
      );
    } else {
      filtered = [
        ...all.filter((item) => item.group !== "Analyses"),
        ...all
          .filter((item) => item.group === "Analyses")
          .slice(0, 4),
      ];
    }

    return filtered.map((item) => ({
      ...item,
      run: () => {
        closePalette();
        item.run();
      },
    }));
  }, [
    query,
    analyses,
    navigate,
    openAnalysis,
    theme,
    animationsEnabled,
    setSetting,
    setPaletteOpen,
    toast,
  ]);

  // Reset the active command when the query changes.
  useEffect(() => {
    setIndex(0);
  }, [query]);

  // Keep the active command inside the visible results area.
  useEffect(() => {
    if (!paletteOpen || items.length === 0) return;

    listRef.current
      ?.querySelector(`[data-idx="${index}"]`)
      ?.scrollIntoView({
        block: "nearest",
      });
  }, [index, items.length, paletteOpen]);

  // Keep the active index within the filtered results.
  useEffect(() => {
    setIndex((current) =>
      Math.min(Math.max(items.length - 1, 0), current)
    );
  }, [items.length]);

  if (!paletteOpen) return null;

  const activeOptionId =
    items.length > 0 ? `command-option-${index}` : undefined;

  // Keyboard navigation.
  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setPaletteOpen(false);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();

      setIndex((current) =>
        Math.min(Math.max(items.length - 1, 0), current + 1)
      );

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      setIndex((current) => Math.max(0, current - 1));

      return;
    }

    if (event.key === "Home" && items.length > 0) {
      event.preventDefault();
      setIndex(0);
      return;
    }

    if (event.key === "End" && items.length > 0) {
      event.preventDefault();
      setIndex(items.length - 1);
      return;
    }

    if (
      event.key === "Enter" &&
      !event.isComposing &&
      items.length > 0
    ) {
      event.preventDefault();
      items[index]?.run();
    }
  };

  let lastGroup = null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12vh]"
      onKeyDown={onKeyDown}
    >
      {/* Backdrop */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close command palette"
        className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm"
        onClick={() => setPaletteOpen(false)}
      />

      {/* Command palette */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="panel pop-in relative w-full max-w-xl overflow-hidden"
        style={{
          background: "var(--surface)",
        }}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search
            size={17}
            className="shrink-0 text-mute"
            aria-hidden="true"
          />

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages, analyses and actions..."
            aria-label="Search commands"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={activeOptionId}
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-mute"
          />

          <kbd className="shrink-0 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-mute">
            ESC
          </kbd>
        </div>

        {/* Command results */}
        <ul
          ref={listRef}
          id="command-results"
          className="scrollbar-thin max-h-[50vh] overflow-y-auto p-2"
          role="listbox"
          aria-label="Available commands"
        >
          {items.length === 0 && (
            <li
              className="px-4 py-10 text-center text-sm text-mute"
              role="presentation"
            >
              No results for "{query}".
            </li>
          )}

          {items.map((item, itemIndex) => {
            const showGroupHeader = item.group !== lastGroup;
            lastGroup = item.group;

            const Icon = item.icon;
            const isActive = itemIndex === index;

            return (
              <li
                key={item.id}
                role="presentation"
              >
                {showGroupHeader && (
                  <p className="hud-label px-3 pb-1 pt-3">
                    {item.group}
                  </p>
                )}

                <button
                  id={`command-option-${itemIndex}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-idx={itemIndex}
                  onClick={item.run}
                  onMouseMove={() => {
                    if (!isActive) setIndex(itemIndex);
                  }}
                  className={clsx(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                    isActive
                      ? "bg-accent/10 text-accent"
                      : "text-ink hover:bg-surface-2"
                  )}
                >
                  <Icon
                    size={16}
                    className="shrink-0"
                    aria-hidden="true"
                  />

                  <span className="min-w-0 flex-1 truncate">
                    {item.label}
                  </span>

                  {item.hint && (
                    <span className="hidden truncate text-xs text-mute sm:block">
                      {item.hint}
                    </span>
                  )}

                  {isActive && (
                    <CornerDownLeft
                      size={13}
                      className="shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Keyboard shortcut footer */}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
          <p className="text-[10px] text-mute">
            Navigate with ↑ ↓ keys
          </p>

          <p className="text-[10px] text-mute">
            <kbd className="rounded border border-line px-1 py-0.5 font-mono">
              ENTER
            </kbd>
            {" "}to select
          </p>
        </div>
      </div>
    </div>
  );
}
