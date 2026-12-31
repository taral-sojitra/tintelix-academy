"use client";

import { Component as ReactComponent, startTransition, use, useEffect, useRef, useState, type ReactNode } from "react";
import type { LoadedLesson } from "@tintelix/content/lessons";
import type { Component } from "@tintelix/schema";
import { ApiLessonView } from "../api/ApiLessonView";
import { DsaLessonView } from "../dsa/DsaLessonView";
import { ShellLessonView } from "../shell/ShellLessonView";
import { SqlLessonView } from "../sql/SqlLessonView";
import { forgetLessonFile, LessonLoadError, lessonFile } from "./lessonFile";
import { LessonPlayer } from "./LessonPlayer";
import { LessonWarmer } from "./LessonWarmer";

interface Props {
  home: string;
  slug: string;
  /** A diagram lesson's component cards, in its order; empty for other kinds. */
  components: Component[];
  /** The next open lesson in this subject, fetched early so moving on shows no wait. */
  next?: { home: string; slug: string };
}

/**
 * The interactive part of a lesson page. The page's HTML already holds the lesson; this downloads just this lesson's
 * file and plays it in the view for its kind. A file that doesn't arrive shows a way to try again.
 *
 * There is deliberately no Suspense boundary here. React sends a large boundary as a placeholder plus a later swap, even
 * when it's ready, so with one the prerendered page would carry "loading" and hide the lesson until a script ran.
 * Without one, the server waits for the lesson and writes it into the page; the browser keeps that HTML until the file
 * arrives; and moving to another lesson keeps the current page on screen until the next is ready (the next lesson, and
 * any lesson link pointed at, are fetched early so that wait is usually nothing).
 */
export function LessonHost({ home, slug, components, next }: Props) {
  return (
    <LoadBoundary forget={() => forgetLessonFile(home, slug)}>
      <Loaded home={home} slug={slug} components={components} />
      <LessonWarmer next={next} />
    </LoadBoundary>
  );
}

function Loaded({ home, slug, components }: Omit<Props, "next">) {
  // React reads the status the file's promise carries, so a file that's already here renders without a wait.
  const loaded = use(lessonFile(home, slug) as Promise<LoadedLesson>);
  switch (loaded.kind) {
    case "diagram":
      return <LessonPlayer lesson={loaded.lesson} components={components} />;
    case "sql":
      return <SqlLessonView lesson={loaded.lesson} />;
    case "api":
      return <ApiLessonView lesson={loaded.lesson} />;
    case "linux":
      return <ShellLessonView lesson={loaded.lesson} />;
    case "dsa":
      return <DsaLessonView lesson={loaded.lesson} code={loaded.code} />;
  }
}

/**
 * What a lesson that didn't arrive shows. "Try again" says it's working while the file is on its way; when a retry
 * fails too (`again`), keyboard focus goes back to the button, which the new error box replaces.
 */
export function LessonFailed({ onRetry, onReload, again = false }: { onRetry: () => void; onReload: () => void; again?: boolean }) {
  const [trying, setTrying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (again) button.current?.focus();
  }, [again]);
  return (
    <div className="lesson-failed" role="alert" aria-busy={trying || undefined}>
      <h2>This lesson didn&apos;t load</h2>
      <p>Check your connection, then try again.</p>
      <div className="lesson-failed-acts">
        <button
          ref={button}
          type="button"
          className="btn primary"
          disabled={trying}
          onClick={() => {
            setTrying(true);
            onRetry();
          }}
        >
          {trying ? "Trying again…" : "Try again"}
        </button>
        <button type="button" className="btn ghost" onClick={onReload}>
          Reload the page
        </button>
      </div>
    </div>
  );
}

/**
 * Catches a lesson file that didn't load; any other error goes on up, as it would without this. A failure is
 * forgotten when the page leaves, so coming back downloads the lesson again.
 */
class LoadBoundary extends ReactComponent<{ children: ReactNode; forget: () => void }, { failed: boolean; error: unknown; attempts: number }> {
  override state = { failed: false, error: undefined as unknown, attempts: 0 };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  override componentWillUnmount() {
    if (this.state.failed) this.props.forget();
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    if (!(this.state.error instanceof LessonLoadError)) throw this.state.error;
    // As a transition, so the box stays up (showing "Trying again…") while the file is on its way.
    const retry = () => {
      this.props.forget();
      startTransition(() => this.setState((s) => ({ failed: false, error: undefined, attempts: s.attempts + 1 })));
    };
    return <LessonFailed onRetry={retry} onReload={() => window.location.reload()} again={this.state.attempts > 0} />;
  }
}
