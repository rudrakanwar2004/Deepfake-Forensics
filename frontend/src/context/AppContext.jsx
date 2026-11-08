import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocalStorage, clearAllStoredData } from "../hooks/useLocalStorage.js";
import { useHashRoute } from "../hooks/useHashRoute.js";
import {
  buildSeedHistory,
  SEED_ACTIVITY,
  SEED_NOTIFICATIONS,
  SAMPLE_IMAGES,
  CATEGORIES,
} from "../data/mockAnalyses.js";
import { isValidScores } from "../utils/scoreUtils.js";
import { imageRegistry, readImageFile, validateFile } from "../utils/imageUtils.js";

const AppContext = createContext(null);

export const DEFAULT_SETTINGS = {
  theme: "dark",
  animations: true,
  showOverlays: true,
  defaultView: "annotated", // annotated | original
  defaultZoom: "fit", // fit | actual
  showHeatmap: true,
  autoFocus: true,
  sidebarCollapsed: false,
  simulateFailure: false,
  fastMode: false,
};

function validateSettings(stored) {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return undefined;
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (typeof stored[key] === typeof DEFAULT_SETTINGS[key]) out[key] = stored[key];
  }
  if (!["dark", "light"].includes(out.theme)) out.theme = "dark";
  if (!["annotated", "original"].includes(out.defaultView)) out.defaultView = "annotated";
  if (!["fit", "actual"].includes(out.defaultZoom)) out.defaultZoom = "fit";
  return out;
}

function validateHistory(stored) {
  if (!Array.isArray(stored)) return undefined;
  const valid = stored.filter(
    (e) =>
      e &&
      typeof e.id === "string" &&
      typeof e.fileName === "string" &&
      CATEGORIES[e.category] &&
      isValidScores(e.scores) &&
      Array.isArray(e.findings) &&
      e.findings.every((x) => x && x.box && typeof x.id === "string" && typeof x.title === "string") &&
      e.explanation &&
      e.context &&
      !Number.isNaN(new Date(e.createdAt).getTime()) &&
      (e.sampleId == null || SAMPLE_IMAGES[e.sampleId])
  );
  // Everything was corrupt → fall back to the seeded demo data
  return stored.length > 0 && valid.length === 0 ? undefined : valid;
}

const seedHistory = buildSeedHistory();
const seedActivity = SEED_ACTIVITY.map((a) => ({
  id: a.id,
  type: a.type,
  text: a.text,
  at: new Date(Date.now() - a.hoursAgo * 3600 * 1000).toISOString(),
}));
const seedNotifications = SEED_NOTIFICATIONS.map((n) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  read: n.read,
  at: new Date(Date.now() - n.hoursAgo * 3600 * 1000).toISOString(),
}));

const validateList = (stored) => (Array.isArray(stored) ? stored.filter((x) => x && typeof x.id === "string" && typeof x.at === "string") : undefined);

export function AppProvider({ children }) {
  const { route, navigate } = useHashRoute();
  const [settings, setSettings] = useLocalStorage("settings", DEFAULT_SETTINGS, validateSettings);
  const [history, setHistory] = useLocalStorage("history.v1", seedHistory, validateHistory);
  const [activity, setActivity] = useLocalStorage("activity", seedActivity, validateList);
  const [notifications, setNotifications] = useLocalStorage("notifications", seedNotifications, validateList);
  const [activeId, setActiveId] = useLocalStorage("active", null, (v) => (typeof v === "string" ? v : undefined));
  const [toasts, setToasts] = useState([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [imageVersion, setImageVersion] = useState(0);
  const toastId = useRef(0);

  // Apply theme + motion preferences to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", settings.theme === "light");
    root.classList.toggle("dark", settings.theme === "dark");
    root.classList.toggle("reduce-motion", !settings.animations);
  }, [settings.theme, settings.animations]);

  // Global ⌘K / Ctrl+K
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setSetting = useCallback((key, value) => setSettings((s) => ({ ...s, [key]: value })), [setSettings]);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    ({ type = "info", title, message, action, duration = 4500 }) => {
      const id = ++toastId.current;
      setToasts((t) => [...t.slice(-3), { id, type, title, message, action }]);
      if (duration) setTimeout(() => dismissToast(id), duration);
      return id;
    },
    [dismissToast]
  );

  const pushActivity = useCallback(
    (type, text) => setActivity((a) => [{ id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, type, text, at: new Date().toISOString() }, ...a].slice(0, 40)),
    [setActivity]
  );

  const pushNotification = useCallback(
    (title, body) =>
      setNotifications((n) => [{ id: `n-${Date.now()}`, title, body, read: false, at: new Date().toISOString() }, ...n].slice(0, 20)),
    [setNotifications]
  );

  const addAnalysis = useCallback(
    (entry) => {
      setHistory((h) => [entry, ...h].slice(0, 60));
      setActiveId(entry.id);
      pushActivity("analysis", `Analysis completed: ${entry.fileName}`);
      if (entry.scores.ai >= 50) pushNotification("High manipulation score", `${entry.fileName} scored ${entry.scores.ai}% AI-manipulation (mock).`);
    },
    [setHistory, setActiveId, pushActivity, pushNotification]
  );

  const removeAnalysis = useCallback(
    (id) => {
      const index = history.findIndex((e) => e.id === id);
      if (index < 0) return;
      const entry = history[index];
      setHistory((h) => h.filter((e) => e.id !== id));
      toast({
        type: "info",
        title: "Analysis removed",
        message: entry.fileName,
        action: {
          label: "Undo",
          onClick: () =>
            setHistory((h) => {
              if (h.some((e) => e.id === id)) return h;
              const copy = [...h];
              copy.splice(Math.min(index, copy.length), 0, entry);
              return copy;
            }),
        },
      });
    },
    [history, setHistory, toast]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    setActiveId(null);
    pushActivity("system", "Analysis history cleared");
    toast({ type: "success", title: "History cleared", message: "All saved analyses were removed from this browser." });
  }, [setHistory, setActiveId, pushActivity, toast]);

  const openAnalysis = useCallback(
    (id, page = "new", params) => {
      setActiveId(id);
      navigate(page, page === "new" ? { open: id, ...params } : params);
    },
    [setActiveId, navigate]
  );

  /** Resolve the best available image for an entry. */
  const resolveImage = useCallback(
    (entry) => {
      void imageVersion; // re-render when an image gets restored
      if (!entry) return { src: null, full: false };
      if (entry.sampleId && SAMPLE_IMAGES[entry.sampleId]) return { src: SAMPLE_IMAGES[entry.sampleId], full: true };
      const live = imageRegistry.get(entry.id);
      if (live) return { src: live, full: true };
      if (entry.thumb) return { src: entry.thumb, full: false };
      return { src: null, full: false };
    },
    [imageVersion]
  );

  const restoreImage = useCallback(
    async (id, file) => {
      const err = validateFile(file);
      if (err) {
        toast({ type: "error", title: "Can't use that file", message: err });
        return false;
      }
      try {
        const meta = await readImageFile(file);
        imageRegistry.set(id, meta.src);
        setImageVersion((v) => v + 1);
        toast({ type: "success", title: "Image re-attached", message: "The original image is available again for this session." });
        return true;
      } catch (e) {
        toast({ type: "error", title: "Couldn't read image", message: e.message });
        return false;
      }
    },
    [toast]
  );

  const restoreDemoHistory = useCallback(() => {
    setHistory(buildSeedHistory());
    setActiveId(null);
    toast({ type: "success", title: "Demo history restored", message: "The seeded example analyses are back." });
  }, [setHistory, setActiveId, toast]);

  const markNotificationsRead = useCallback(() => setNotifications((n) => n.map((x) => ({ ...x, read: true }))), [setNotifications]);

  const resetAllData = useCallback(() => {
    clearAllStoredData();
    setSettings(DEFAULT_SETTINGS);
    setHistory(buildSeedHistory());
    setActivity(seedActivity);
    setNotifications(seedNotifications);
    setActiveId(null);
    toast({ type: "success", title: "Prototype data reset", message: "Local storage was cleared and the demo data was restored." });
  }, [setSettings, setHistory, setActivity, setNotifications, setActiveId, toast]);

  const activeAnalysis = useMemo(() => history.find((e) => e.id === activeId) || null, [history, activeId]);

  const value = {
    route,
    navigate,
    settings,
    setSetting,
    history,
    activity,
    notifications,
    activeId,
    setActiveId,
    activeAnalysis,
    addAnalysis,
    removeAnalysis,
    clearHistory,
    openAnalysis,
    resolveImage,
    restoreImage,
    toasts,
    toast,
    dismissToast,
    pushActivity,
    markNotificationsRead,
    paletteOpen,
    setPaletteOpen,
    mobileNavOpen,
    setMobileNavOpen,
    resetAllData,
    restoreDemoHistory,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
