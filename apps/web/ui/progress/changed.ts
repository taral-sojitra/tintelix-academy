/**
 * Set whenever this browser's progress is restored or cleared from the progress page. Other open tabs see the change
 * (a `storage` event) and reload, so none writes the state it had in memory back over the new one.
 */
export const STORE_CHANGED_KEY = "tintelix-store-changed";

/** Tells other open tabs that progress changed under them. Quietly does nothing when storage is blocked. */
export function announceStoreChanged(): void {
  try {
    localStorage.setItem(STORE_CHANGED_KEY, `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  } catch {
    // Storage blocked: nothing was restored or cleared either.
  }
}
