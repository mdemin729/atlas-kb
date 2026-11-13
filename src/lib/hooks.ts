import { useCallback, useState } from "react";

/**
 * A boolean that survives a reload (a collapsed panel, for example). It is a per-browser
 * convenience: without storage it simply lasts until the page is reloaded.
 */
export function usePersistentFlag(key: string, initial = false): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === "1";
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        localStorage.setItem(key, next ? "1" : "0");
      } catch {
        // storage is blocked or full: keep the choice in memory only
      }
    },
    [key],
  );
  return [value, set];
}
