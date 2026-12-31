"use client";

import { useEffect } from "react";
import { STORE_CHANGED_KEY } from "./progress/changed";

const mark = () => {
  try {
    return localStorage.getItem(STORE_CHANGED_KEY);
  } catch {
    return null;
  }
};

/**
 * Lesson, Lab and Practice pages keep some progress in memory and write it back as the learner goes. When another tab
 * restores a backup or starts over, this tab reloads, so it shows the new progress and can't write its old copy over
 * it. A page brought back from the browser's back-forward cache after such a change reloads too. Renders nothing.
 */
export function StoreWatcher({ reload = () => window.location.reload() }: { reload?: () => void }) {
  useEffect(() => {
    const seen = mark();
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORE_CHANGED_KEY && e.newValue !== null) reload();
    };
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && mark() !== seen) reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onShow);
    };
  }, [reload]);
  return null;
}
