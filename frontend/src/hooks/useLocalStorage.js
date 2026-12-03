
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export const STORAGE_PREFIX = "dfx.";

/* ============================================================
   1. STORAGE ACCESS
============================================================ */

/**
 * Safely retrieves localStorage.
 *
 * Returns null when storage is unavailable or inaccessible.
 */
function getStorage() {
  try {
    if (typeof window === "undefined") {
      return null;
    }

    return window.localStorage;
  } catch {
    return null;
  }
}

/* ============================================================
   2. READ STORED DATA
============================================================ */

/**
 * Reads and parses a stored value.
 *
 * If parsing or validation fails, the initial value is returned.
 *
 * validate(parsed):
 * - Returns a cleaned value when valid.
 * - Returns undefined to reject stored data.
 */
function readStored(key, initial, validate) {
  try {
    const storage = getStorage();

    if (!storage) {
      return initial;
    }

    const raw = storage.getItem(key);

    if (raw === null) {
      return initial;
    }

    const parsed = JSON.parse(raw);

    if (typeof validate === "function") {
      const validated = validate(parsed);

      return validated === undefined
        ? initial
        : validated;
    }

    return parsed;
  } catch {
    // Missing, corrupted or inaccessible storage.
    return initial;
  }
}

/* ============================================================
   3. WRITE STORED DATA
============================================================ */

/**
 * Safely serializes and saves a value.
 *
 * Returns false if serialization or storage fails.
 */
function writeStored(key, value) {
  try {
    const storage = getStorage();

    if (!storage) {
      return false;
    }

    const serialized = JSON.stringify(value);

    if (serialized === undefined) {
      return false;
    }

    storage.setItem(key, serialized);

    return true;
  } catch {
    // Quota exceeded, circular data or storage disabled.
    return false;
  }
}

/* ============================================================
   4. USE LOCAL STORAGE HOOK
============================================================ */

/**
 * React state that persists to localStorage.
 *
 * Supports:
 * - Initial values
 * - Optional validation
 * - Functional state updates
 * - Cross-tab synchronization
 * - Safe fallback when storage is unavailable
 *
 * Returns:
 * [value, setValue, reset]
 */
export function useLocalStorage(key, initial, validate) {
  const fullKey = STORAGE_PREFIX + key;

  const initialRef = useRef(initial);
  const validateRef = useRef(validate);

  // Keep the latest validator available to storage events.
  validateRef.current = validate;

  const [value, setValue] = useState(() =>
    readStored(fullKey, initialRef.current, validateRef.current)
  );

  /* ---------- Persist state changes ---------- */

  useEffect(() => {
    writeStored(fullKey, value);
  }, [fullKey, value]);

  /* ---------- Cross-tab synchronization ---------- */

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleStorageChange = (event) => {
      if (event.key !== fullKey) {
        return;
      }

      // The value was removed in another browser tab.
      if (event.newValue === null) {
        setValue(initialRef.current);
        return;
      }

      try {
        const parsed = JSON.parse(event.newValue);

        const validator = validateRef.current;

        const validated =
          typeof validator === "function"
            ? validator(parsed)
            : parsed;

        setValue(
          validated === undefined
            ? initialRef.current
            : validated
        );
      } catch {
        setValue(initialRef.current);
      }
    };

    window.addEventListener(
      "storage",
      handleStorageChange
    );

    return () => {
      window.removeEventListener(
        "storage",
        handleStorageChange
      );
    };
  }, [fullKey]);

  /* ---------- Reset to initial value ---------- */

  const reset = useCallback(() => {
    setValue(initialRef.current);
  }, []);

  return [value, setValue, reset];
}

/* ============================================================
   5. CLEAR APPLICATION STORAGE
============================================================ */

/**
 * Removes all localStorage entries belonging to VeriSight.
 *
 * Other applications' localStorage entries are preserved.
 */
export function clearAllStoredData() {
  try {
    const storage = getStorage();

    if (!storage) {
      return false;
    }

    const keysToRemove = [];

    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);

      if (
        typeof key === "string" &&
        key.startsWith(STORAGE_PREFIX)
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach((key) => {
      storage.removeItem(key);
    });

    return true;
  } catch {
    return false;
  }
}
