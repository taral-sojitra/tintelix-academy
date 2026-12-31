import { hasLesson, loadLesson, type LoadedLesson } from "@tintelix/content/lessons";

/** A lesson file that didn't arrive: offline, or a file from an older deploy that's gone. */
export class LessonLoadError extends Error {
  constructor(
    readonly key: string,
    options?: { cause?: unknown },
  ) {
    super(`Lesson ${key} didn't load`, options);
    this.name = "LessonLoadError";
  }
}

/** A lesson file's promise, marked as it settles so React's `use` reads a ready one without suspending. */
export type LessonFile = Promise<LoadedLesson> & { status?: "pending" | "fulfilled" | "rejected"; value?: LoadedLesson; reason?: unknown };

const files = new Map<string, LessonFile>();

/**
 * The lesson at `/<home>/<slug>`, one promise per lesson for the page's life. A failure stays, so asking again (React
 * rendering again once the promise settles) gets the error rather than a fresh download in a loop; `forgetLessonFile`
 * clears it for Try again.
 */
export function lessonFile(home: string, slug: string, load: (home: string, slug: string) => Promise<LoadedLesson> = loadLesson): LessonFile {
  const key = `${home}/${slug}`;
  const cached = files.get(key);
  if (cached) return cached;
  const file: LessonFile = load(home, slug).then(
    (value) => {
      file.status = "fulfilled";
      file.value = value;
      return value;
    },
    (cause: unknown) => {
      const reason = new LessonLoadError(key, { cause });
      file.status = "rejected";
      file.reason = reason;
      throw reason;
    },
  );
  file.status = "pending";
  files.set(key, file);
  return file;
}

/** Clears a lesson file that failed, so the next ask downloads it again. A file that loaded, or is loading, stays. */
export function forgetLessonFile(home: string, slug: string): void {
  const key = `${home}/${slug}`;
  if (files.get(key)?.status === "rejected") files.delete(key);
}

/**
 * Start downloading a lesson's file early. Paths that are no lesson are ignored. A failed early fetch is cleared, so
 * opening the lesson tries again (and only that failure is shown).
 */
export function warmLesson(home: string, slug: string): void {
  if (!hasLesson(home, slug)) return;
  lessonFile(home, slug).catch(() => forgetLessonFile(home, slug));
}

/** Tests only: forget every lesson file. */
export function forgetLessonFiles(): void {
  files.clear();
}
