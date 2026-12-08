import { DEFAULT_PREFERENCES, STORAGE_KEY, sanitize, writeStored, type Preferences } from "./model";

/**
 * The local copy of the appearance choices as an external store (read with useSyncExternalStore), so React never needs an effect to
 * copy browser storage into state. It is only a cache for the first paint: the server copy (API-234) wins after a sign in.
 */
let cache: { raw: string | null; value: Preferences } | null = null;
const listeners = new Set<() => void>();

export function getSnapshot(): Preferences {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage blocked: the cache below still holds what this tab chose */
    return cache?.value ?? DEFAULT_PREFERENCES;
  }
  if (cache && cache.raw === raw) return cache.value;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw ?? "null");
  } catch {
    /* a damaged copy reads as the defaults */
  }
  cache = { raw, value: sanitize(parsed) };
  return cache.value;
}

export const getServerSnapshot = (): Preferences => DEFAULT_PREFERENCES;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener); // another tab changed the choice
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function setLocal(p: Preferences): void {
  writeStored(p);
  cache = { raw: JSON.stringify(p), value: p };
  listeners.forEach((l) => l());
}
