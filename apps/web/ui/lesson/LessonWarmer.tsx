"use client";

import { useEffect } from "react";
import { warmLesson } from "./lessonFile";

/** How long a quiet moment may take before the next lesson is fetched anyway. */
const IDLE_MS = 1500;

/**
 * Fetches lessons before they're opened, so moving on shows no wait: the next lesson once the browser is idle, and any
 * lesson link the visitor points at or tabs to. Renders nothing.
 */
export function LessonWarmer({ next }: { next?: { home: string; slug: string } }) {
  const home = next?.home;
  const slug = next?.slug;
  useEffect(() => {
    if (!home || !slug) return;
    const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const run = () => warmLesson(home, slug);
    if (win.requestIdleCallback && win.cancelIdleCallback) {
      const id = win.requestIdleCallback(run, { timeout: IDLE_MS });
      const cancel = win.cancelIdleCallback;
      return () => cancel(id);
    }
    const id = window.setTimeout(run, IDLE_MS);
    return () => window.clearTimeout(id);
  }, [home, slug]);

  useEffect(() => {
    const warmed = new Set<string>();
    const onPoint = (e: Event) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length !== 2) return;
      const key = parts.join("/");
      if (warmed.has(key)) return;
      warmed.add(key);
      warmLesson(parts[0]!, parts[1]!);
    };
    document.addEventListener("pointerover", onPoint);
    document.addEventListener("focusin", onPoint);
    return () => {
      document.removeEventListener("pointerover", onPoint);
      document.removeEventListener("focusin", onPoint);
    };
  }, []);

  return null;
}
