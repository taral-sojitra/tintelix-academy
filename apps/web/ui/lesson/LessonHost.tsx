"use client";

import { Component as ReactComponent, Suspense, use, type ReactNode } from "react";
import type { LoadedLesson } from "@tintelix/content/lessons";
import type { Component } from "@tintelix/schema";
import { ApiLessonView } from "../api/ApiLessonView";
import { DsaLessonView } from "../dsa/DsaLessonView";
import { ShellLessonView } from "../shell/ShellLessonView";
import { SqlLessonView } from "../sql/SqlLessonView";
import { LessonLoadError, lessonFile } from "./lessonFile";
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
 * file and plays it in the view for its kind. Moving between lessons shows "Loading lesson…" only while a file is on
 * its way, and a file that doesn't arrive shows a way to try again.
 */
export function LessonHost({ home, slug, components, next }: Props) {
  return (
    <LoadBoundary>
      <Suspense
        fallback={
          <div className="lesson-loading" role="status">
            Loading lesson…
          </div>
        }
      >
        <Loaded home={home} slug={slug} components={components} />
        <LessonWarmer next={next} />
      </Suspense>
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

/** What a lesson that didn't arrive shows. */
export function LessonFailed({ onRetry, onReload }: { onRetry: () => void; onReload: () => void }) {
  return (
    <div className="lesson-failed" role="alert">
      <h2>This lesson didn&apos;t load</h2>
      <p>Check your connection, then try again.</p>
      <div className="lesson-failed-acts">
        <button type="button" className="btn primary" onClick={onRetry}>
          Try again
        </button>
        <button type="button" className="btn ghost" onClick={onReload}>
          Reload the page
        </button>
      </div>
    </div>
  );
}

/** Catches a lesson file that didn't load; any other error goes on up, as it would without this. */
class LoadBoundary extends ReactComponent<{ children: ReactNode }, { failed: boolean; error: unknown }> {
  override state = { failed: false, error: undefined as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    if (!(this.state.error instanceof LessonLoadError)) throw this.state.error;
    return <LessonFailed onRetry={() => this.setState({ failed: false, error: undefined })} onReload={() => window.location.reload()} />;
  }
}
