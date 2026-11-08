import { useCallback, useEffect, useRef, useState } from "react";

export const STORAGE_PREFIX = "dfx.";

function readStored(key, initial, validate) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw == null) return initial;
    const parsed = JSON.parse(raw);
    if (validate) {
      const result = validate(parsed);
      return result === undefined ? initial : result;
    }
    return parsed;
  } catch {
    // Missing, corrupt or inaccessible storage → fall back to defaults.
    return initial;
  }
}

/**
 * useState that persists to localStorage.
 * `validate(parsed)` may return a cleaned value, or `undefined` to reject stored data.
 * Broken JSON / blocked storage never throws.
 */
export function useLocalStorage(key, initial, validate) {
  const fullKey = STORAGE_PREFIX + key;
  const initialRef = useRef(initial);
  const [value, setValue] = useState(() => readStored(fullKey, initial, validate));

  useEffect(() => {
    try {
      window.localStorage.setItem(fullKey, JSON.stringify(value));
    } catch {
      /* quota exceeded or storage disabled – keep working in memory */
    }
  }, [fullKey, value]);

  const reset = useCallback(() => setValue(initialRef.current), []);
  return [value, setValue, reset];
}

export function clearAllStoredData() {
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith(STORAGE_PREFIX))
      .forEach((k) => window.localStorage.removeItem(k));
    return true;
  } catch {
    return false;
  }
}
