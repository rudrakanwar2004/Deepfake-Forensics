
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useLocalStorage,
  clearAllStoredData,
} from "../hooks/useLocalStorage.js";

import { useHashRoute } from "../hooks/useHashRoute.js";

import {
  buildSeedHistory,
  SEED_ACTIVITY,
  SEED_NOTIFICATIONS,
  SAMPLE_IMAGES,
} from "../data/mockAnalyses.js";

import { isValidScores } from "../utils/scoreUtils.js";

import {
  imageRegistry,
  readImageFile,
  validateFile,
} from "../utils/imageUtils.js";

import {
  saveOriginalImage,
  getOriginalImage,
  deleteOriginalImage,
  clearOriginalImages,
} from "../utils/imageStorage.js";

const AppContext = createContext(null);

/* ============================================================
   1. DEFAULT SETTINGS
============================================================ */

export const DEFAULT_SETTINGS = {
  theme: "dark",
  animations: true,
  showOverlays: true,
  defaultView: "annotated",
  defaultZoom: "fit",
  showHeatmap: true,
  autoFocus: true,
  sidebarCollapsed: false,
  simulateFailure: false,
  fastMode: false,
};

/* ============================================================
   2. SETTINGS VALIDATION
============================================================ */

function validateSettings(stored) {
  if (
    !stored ||
    typeof stored !== "object" ||
    Array.isArray(stored)
  ) {
    return undefined;
  }

  const out = { ...DEFAULT_SETTINGS };

  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (
      typeof stored[key] ===
      typeof DEFAULT_SETTINGS[key]
    ) {
      out[key] = stored[key];
    }
  }

  if (!["dark", "light"].includes(out.theme)) {
    out.theme = "dark";
  }

  if (!["annotated", "original"].includes(out.defaultView)) {
    out.defaultView = "annotated";
  }

  if (!["fit", "actual"].includes(out.defaultZoom)) {
    out.defaultZoom = "fit";
  }

  return out;
}

function isValidSettingValue(key, value) {
  if (
    !Object.prototype.hasOwnProperty.call(
      DEFAULT_SETTINGS,
      key
    )
  ) {
    return false;
  }

  if (typeof value !== typeof DEFAULT_SETTINGS[key]) {
    return false;
  }

  if (
    key === "theme" &&
    !["dark", "light"].includes(value)
  ) {
    return false;
  }

  if (
    key === "defaultView" &&
    !["annotated", "original"].includes(value)
  ) {
    return false;
  }

  if (
    key === "defaultZoom" &&
    !["fit", "actual"].includes(value)
  ) {
    return false;
  }

  return true;
}

/* ============================================================
   3. ANALYSIS HISTORY VALIDATION
============================================================ */

function isValidFinding(finding) {
  return (
    finding &&
    typeof finding === "object" &&
    !Array.isArray(finding) &&
    typeof finding.id === "string" &&
    finding.id.trim().length > 0 &&
    typeof finding.title === "string" &&
    finding.box &&
    typeof finding.box === "object" &&
    !Array.isArray(finding.box)
  );
}

function validateHistory(stored) {
  if (!Array.isArray(stored)) {
    return undefined;
  }

  const valid = stored.filter((entry) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      typeof entry.id !== "string" ||
      !entry.id.trim() ||
      typeof entry.fileName !== "string" ||
      typeof entry.category !== "string" ||
      !Array.isArray(entry.findings) ||
      !entry.explanation ||
      typeof entry.explanation !== "object" ||
      Array.isArray(entry.explanation) ||
      !entry.context ||
      typeof entry.context !== "object" ||
      Array.isArray(entry.context) ||
      !Number.isFinite(
        new Date(entry.createdAt).getTime()
      )
    ) {
      return false;
    }

    if (
      entry.scores != null &&
      !isValidScores(entry.scores)
    ) {
      return false;
    }

    if (!entry.findings.every(isValidFinding)) {
      return false;
    }

    if (
      entry.sampleId != null &&
      !SAMPLE_IMAGES[entry.sampleId]
    ) {
      return false;
    }

    return true;
  });

  return stored.length > 0 && valid.length === 0
    ? undefined
    : valid;
}

/* ============================================================
   4. INITIAL DATA
============================================================ */

const seedHistory = buildSeedHistory();

const seedActivity = SEED_ACTIVITY.map((item) => ({
  id: item.id,
  type: item.type,
  text: item.text,
  at: new Date(
    Date.now() - item.hoursAgo * 3600 * 1000
  ).toISOString(),
}));

const seedNotifications = SEED_NOTIFICATIONS.map((item) => ({
  id: item.id,
  title: item.title,
  body: item.body,
  read: item.read,
  at: new Date(
    Date.now() - item.hoursAgo * 3600 * 1000
  ).toISOString(),
}));

const validateList = (stored) =>
  Array.isArray(stored)
    ? stored.filter(
        (item) =>
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          typeof item.id === "string" &&
          typeof item.at === "string"
      )
    : undefined;

/* ============================================================
   5. APP PROVIDER
============================================================ */

export function AppProvider({ children }) {
  const { route, navigate } = useHashRoute();

  /* ---------- Persistent application state ---------- */

  const [settings, setSettings] = useLocalStorage(
    "settings",
    DEFAULT_SETTINGS,
    validateSettings
  );

  const [history, setHistory] = useLocalStorage(
    "history.v1",
    seedHistory,
    validateHistory
  );

  const [activity, setActivity] = useLocalStorage(
    "activity",
    seedActivity,
    validateList
  );

  const [notifications, setNotifications] = useLocalStorage(
    "notifications",
    seedNotifications,
    validateList
  );

  const [activeId, setActiveId] = useLocalStorage(
    "active",
    null,
    (value) =>
      typeof value === "string" ? value : undefined
  );

  /* ---------- Temporary interface state ---------- */

  const [toasts, setToasts] = useState([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [imageVersion, setImageVersion] = useState(0);

  /*
   * Original File objects are cached in memory.
   * IndexedDB provides persistent storage across refreshes.
   */
  const originalFiles = useRef(new Map());

  const toastId = useRef(0);
  const toastTimers = useRef(new Map());

  /* ==========================================================
     6. THEME MANAGEMENT
  ========================================================== */

  useEffect(() => {
    const root = document.documentElement;

    root.classList.toggle(
      "light",
      settings.theme === "light"
    );

    root.classList.toggle(
      "dark",
      settings.theme === "dark"
    );

    root.classList.toggle(
      "reduce-motion",
      !settings.animations
    );
  }, [settings.theme, settings.animations]);

  /* ==========================================================
     7. KEYBOARD SHORTCUTS
  ========================================================== */

  useEffect(() => {
    const onKey = (event) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };

    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  /* ==========================================================
     8. SETTINGS
  ========================================================== */

  const setSetting = useCallback(
    (key, value) => {
      if (!isValidSettingValue(key, value)) {
        return;
      }

      setSettings((current) => ({
        ...current,
        [key]: value,
      }));
    },
    [setSettings]
  );

  /* ==========================================================
     9. TOAST MANAGEMENT
  ========================================================== */

  const dismissToast = useCallback((id) => {
    const timer = toastTimers.current.get(id);

    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }

    setToasts((current) =>
      current.filter((item) => item.id !== id)
    );
  }, []);

  const toast = useCallback(
    ({
      type = "info",
      title,
      message,
      action,
      duration = 4500,
    } = {}) => {
      const id = ++toastId.current;

      const normalizedType = [
        "success",
        "error",
        "info",
      ].includes(type)
        ? type
        : "info";

      setToasts((current) => [
        ...current.slice(-3),
        {
          id,
          type: normalizedType,
          title,
          message,
          action,
        },
      ]);

      const validDuration =
        Number.isFinite(Number(duration))
          ? Number(duration)
          : 4500;

      if (validDuration > 0) {
        const timer = window.setTimeout(() => {
          toastTimers.current.delete(id);
          dismissToast(id);
        }, validDuration);

        toastTimers.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  // Clear outstanding toast timers when the provider unmounts.
  useEffect(() => {
    return () => {
      toastTimers.current.forEach((timer) => {
        window.clearTimeout(timer);
      });

      toastTimers.current.clear();
    };
  }, []);

  /* ==========================================================
     10. ACTIVITY MANAGEMENT
  ========================================================== */

  const pushActivity = useCallback(
    (type, text) => {
      if (typeof text !== "string" || !text.trim()) {
        return;
      }

      setActivity((current) => [
        {
          id: `act-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          type:
            typeof type === "string" ? type : "system",
          text,
          at: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 40));
    },
    [setActivity]
  );

  /* ==========================================================
     11. NOTIFICATION MANAGEMENT
  ========================================================== */

  const pushNotification = useCallback(
    (title, body) => {
      if (typeof title !== "string" || !title.trim()) {
        return;
      }

      setNotifications((current) => [
        {
          id: `n-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          title,
          body: typeof body === "string" ? body : "",
          read: false,
          at: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 20));
    },
    [setNotifications]
  );

  const markNotificationsRead = useCallback(() => {
    setNotifications((current) =>
      current.map((item) => ({
        ...item,
        read: true,
      }))
    );
  }, [setNotifications]);

  /* ==========================================================
     12. ANALYSIS MANAGEMENT
  ========================================================== */

  const addAnalysis = useCallback(
    (entry) => {
      /*
       * Use the same validation rules as persistent history.
       * This prevents saving a report that would be rejected
       * when the application reloads.
       */
      const validated = validateHistory([entry]);

      if (!validated || validated.length !== 1) {
        toast({
          type: "error",
          title: "Invalid analysis",
          message: "The analysis result could not be saved. Required report fields are missing or invalid.",
        });

        return false;
      }

      const savedEntry = validated[0];

      setHistory((current) => [
        savedEntry,
        ...current.filter(
          (item) => item.id !== savedEntry.id
        ),
      ].slice(0, 60));

      setActiveId(savedEntry.id);

      pushActivity(
        "analysis",
        `Analysis completed: ${savedEntry.fileName}`
      );

      return true;
    },
    [
      setHistory,
      setActiveId,
      pushActivity,
      toast,
    ]
  );

  const getAnalysis = useCallback(
    (id) =>
      history.find(
        (entry) => String(entry.id) === String(id)
      ) || null,
    [history]
  );

  /*
   * Removing a report does not immediately delete its
   * IndexedDB original image. This allows Undo to restore
   * the report without losing the original file.
   */
  const removeAnalysis = useCallback(
    (id) => {
      const key = String(id);

      const index = history.findIndex(
        (entry) => String(entry.id) === key
      );

      if (index < 0) {
        return;
      }

      const entry = history[index];

      setHistory((current) =>
        current.filter(
          (item) => String(item.id) !== key
        )
      );

      if (String(activeId) === key) {
        setActiveId(null);
      }

      originalFiles.current.delete(key);

      const registeredImage = imageRegistry.get(key);

      if (registeredImage?.startsWith("blob:")) {
        URL.revokeObjectURL(registeredImage);
      }

      imageRegistry.delete(key);

      setImageVersion((version) => version + 1);

      toast({
        type: "info",
        title: "Analysis removed",
        message: entry.fileName,
        action: {
          label: "Undo",
          onClick: () => {
            setHistory((current) => {
              if (
                current.some(
                  (item) => String(item.id) === key
                )
              ) {
                return current;
              }

              const restored = [...current];

              restored.splice(
                Math.min(index, restored.length),
                0,
                entry
              );

              return restored.slice(0, 60);
            });
          },
        },
      });
    },
    [
      history,
      activeId,
      setHistory,
      setActiveId,
      toast,
    ]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    setActiveId(null);

    originalFiles.current.clear();

    for (const imageUrl of imageRegistry.values()) {
      if (imageUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(imageUrl);
      }
    }

    imageRegistry.clear();

    setImageVersion((version) => version + 1);

    clearOriginalImages().catch((error) => {
      console.error(
        "Unable to clear stored original images:",
        error
      );
    });

    pushActivity(
      "system",
      "Analysis history cleared"
    );

    toast({
      type: "success",
      title: "History cleared",
      message: "Saved analyses and their original images were removed.",
    });
  }, [
    setHistory,
    setActiveId,
    pushActivity,
    toast,
  ]);

  /* ==========================================================
     13. REPORT NAVIGATION
  ========================================================== */

  const openAnalysis = useCallback(
    (id, page = "new", params = {}) => {
      const exists = history.some(
        (entry) => String(entry.id) === String(id)
      );

      if (!exists) {
        toast({
          type: "error",
          title: "Analysis unavailable",
          message: "This report could not be found in history.",
        });

        return;
      }

      setActiveId(String(id));

      navigate(
        page,
        page === "new"
          ? { ...params, open: id }
          : params
      );
    },
    [
      history,
      setActiveId,
      navigate,
      toast,
    ]
  );

  /* ==========================================================
     14. IMAGE MANAGEMENT
  ========================================================== */

  /**
   * Resolve the image preview for an analysis.
   *
   * Priority:
   * 1. Sample image
   * 2. Live image registry
   * 3. Persisted thumbnail
   *
   * The original File is retrieved separately from IndexedDB.
   */
  const resolveImage = useCallback(
    (entry) => {
      void imageVersion;

      if (!entry) {
        return {
          src: null,
          full: false,
        };
      }

      if (
        entry.sampleId &&
        SAMPLE_IMAGES[entry.sampleId]
      ) {
        return {
          src: SAMPLE_IMAGES[entry.sampleId],
          full: true,
        };
      }

      const liveImage = imageRegistry.get(
        String(entry.id)
      );

      if (liveImage) {
        return {
          src: liveImage,
          full: true,
        };
      }

      if (entry.thumb) {
        return {
          src: entry.thumb,
          full: false,
        };
      }

      return {
        src: null,
        full: false,
      };
    },
    [imageVersion]
  );

  /**
   * Register the original uploaded File in memory.
   * IndexedDB persistence is handled separately.
   */
  const registerOriginalFile = useCallback(
    (id, file) => {
      if (
        id == null ||
        typeof File === "undefined" ||
        !(file instanceof File)
      ) {
        return false;
      }

      originalFiles.current.set(String(id), file);

      return true;
    },
    []
  );

  /**
   * Synchronous lookup of an original image.
   */
  const getOriginalFile = useCallback(
    (id) => {
      if (id == null) return null;

      return originalFiles.current.get(String(id)) || null;
    },
    []
  );

  /**
   * Load the original image from IndexedDB.
   *
   * 1. Check the in-memory cache.
   * 2. Retrieve the original File from IndexedDB.
   * 3. Rebuild its preview URL.
   * 4. Restore the File to memory.
   * 5. Notify components that the preview is available.
   */
  const loadOriginalFile = useCallback(
    async (id) => {
      if (id == null) {
        return null;
      }

      const key = String(id);

      const cachedFile = originalFiles.current.get(key);

      if (cachedFile) {
        return cachedFile;
      }

      try {
        const file = await getOriginalImage(key);

        if (!file) {
          return null;
        }

        const meta = await readImageFile(file);

        if (!meta?.src) {
          throw new Error(
            "The stored original image could not be loaded."
          );
        }

        const previousUrl = imageRegistry.get(key);

        originalFiles.current.set(key, file);
        imageRegistry.set(key, meta.src);

        if (
          previousUrl &&
          previousUrl !== meta.src &&
          previousUrl.startsWith("blob:")
        ) {
          URL.revokeObjectURL(previousUrl);
        }

        setImageVersion((version) => version + 1);

        return file;
      } catch (error) {
        console.error(
          "Unable to restore original image from IndexedDB:",
          error
        );

        return null;
      }
    },
    []
  );

  /**
   * Reattach an image to an existing analysis.
   * The original File is also saved persistently.
   */
  const restoreImage = useCallback(
    async (id, file) => {
      if (id == null) {
        return false;
      }

      const key = String(id);

      const exists = history.some(
        (entry) => String(entry.id) === key
      );

      if (!exists) {
        toast({
          type: "error",
          title: "Analysis unavailable",
          message: "The selected analysis no longer exists.",
        });

        return false;
      }

      const validationError = validateFile(file);

      if (validationError) {
        toast({
          type: "error",
          title: "Can't use that file",
          message: validationError,
        });

        return false;
      }

      let newPreviewUrl = null;

      try {
        const meta = await readImageFile(file);

        if (!meta?.src) {
          throw new Error(
            "The selected image could not be loaded."
          );
        }

        newPreviewUrl = meta.src;

        // Save the original image before replacing the preview.
        await saveOriginalImage(key, file);

        const previousUrl = imageRegistry.get(key);

        imageRegistry.set(key, newPreviewUrl);
        originalFiles.current.set(key, file);

        // Release the previous preview URL only after success.
        if (
          previousUrl &&
          previousUrl !== newPreviewUrl &&
          previousUrl.startsWith("blob:")
        ) {
          URL.revokeObjectURL(previousUrl);
        }

        setImageVersion((version) => version + 1);

        toast({
          type: "success",
          title: "Image restored",
          message: "The original image is saved and available for region examination.",
        });

        return true;
      } catch (error) {
        // Do not leak a newly created preview if saving failed.
        if (
          newPreviewUrl &&
          newPreviewUrl.startsWith("blob:") &&
          imageRegistry.get(key) !== newPreviewUrl
        ) {
          URL.revokeObjectURL(newPreviewUrl);
        }

        console.error("Image restoration failed:", error);

        toast({
          type: "error",
          title: "Couldn't restore image",
          message:
            error?.message ||
            "Unable to load or save the selected image.",
        });

        return false;
      }
    },
    [history, toast]
  );

  /**
   * Permanently delete an original image and its preview.
   */
  const deleteStoredImage = useCallback(
    async (id) => {
      if (id == null) {
        return false;
      }

      const key = String(id);

      originalFiles.current.delete(key);

      const imageUrl = imageRegistry.get(key);

      if (imageUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(imageUrl);
      }

      imageRegistry.delete(key);

      setImageVersion((version) => version + 1);

      try {
        await deleteOriginalImage(key);
        return true;
      } catch (error) {
        console.error(
          "Unable to delete stored original image:",
          error
        );

        return false;
      }
    },
    []
  );

  /* ==========================================================
     15. DEMO HISTORY
  ========================================================== */

  const restoreDemoHistory = useCallback(() => {
    setHistory(buildSeedHistory());
    setActiveId(null);

    toast({
      type: "success",
      title: "Demo history restored",
      message: "The seeded example analyses are back.",
    });
  }, [
    setHistory,
    setActiveId,
    toast,
  ]);

  /* ==========================================================
     16. RESET APPLICATION DATA
  ========================================================== */

  const resetAllData = useCallback(() => {
    // Clear persistent browser storage.
    Promise.resolve()
      .then(() => clearAllStoredData())
      .catch((error) => {
        console.error(
          "Unable to clear local application storage:",
          error
        );
      });

    // Restore default application state.
    setSettings(DEFAULT_SETTINGS);
    setHistory(buildSeedHistory());
    setActivity(seedActivity);
    setNotifications(seedNotifications);
    setActiveId(null);

    // Clear in-memory original files.
    originalFiles.current.clear();

    // Release all registered Blob URLs.
    for (const imageUrl of imageRegistry.values()) {
      if (imageUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(imageUrl);
      }
    }

    imageRegistry.clear();

    setImageVersion((version) => version + 1);

    // Clear persistent original image storage.
    clearOriginalImages().catch((error) => {
      console.error(
        "Unable to clear persistent original images:",
        error
      );
    });

    toast({
      type: "success",
      title: "Application data reset",
      message: "Local data and stored original images were cleared.",
    });
  }, [
    setSettings,
    setHistory,
    setActivity,
    setNotifications,
    setActiveId,
    toast,
  ]);

  /* ==========================================================
     17. ACTIVE ANALYSIS
  ========================================================== */

  const activeAnalysis = useMemo(
    () =>
      history.find(
        (entry) =>
          String(entry.id) === String(activeId)
      ) || null,
    [history, activeId]
  );

  useEffect(() => {
    if (
      activeId !== null &&
      !history.some(
        (entry) =>
          String(entry.id) === String(activeId)
      )
    ) {
      setActiveId(null);
    }
  }, [
    activeId,
    history,
    setActiveId,
  ]);

  /* ==========================================================
     18. CONTEXT VALUE
  ========================================================== */

  const value = {
    // Navigation
    route,
    navigate,

    // Settings
    settings,
    setSetting,

    // Persistent data
    history,
    activity,
    notifications,

    // Active analysis
    activeId,
    setActiveId,
    activeAnalysis,
    getAnalysis,

    // Analysis operations
    addAnalysis,
    removeAnalysis,
    clearHistory,
    openAnalysis,

    // Image operations
    resolveImage,
    restoreImage,
    registerOriginalFile,
    getOriginalFile,
    loadOriginalFile,
    deleteStoredImage,

    // Toasts
    toasts,
    toast,
    dismissToast,

    // Activity and notifications
    pushActivity,
    pushNotification,
    markNotificationsRead,

    // Interface state
    paletteOpen,
    setPaletteOpen,
    mobileNavOpen,
    setMobileNavOpen,

    // Application operations
    resetAllData,
    restoreDemoHistory,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

/* ============================================================
   19. APP CONTEXT HOOK
============================================================ */

export function useApp() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error(
      "useApp must be used inside AppProvider"
    );
  }

  return context;
}
