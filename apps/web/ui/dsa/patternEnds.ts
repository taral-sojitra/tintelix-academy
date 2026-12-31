import { getDsaLesson, WHICH_PATTERN } from "@tintelix/content";
import type { PatternCard } from "@tintelix/schema";

/** A lesson a "Which pattern?" answer chain can end at: what the quiz shows for it, and the steps it links to. */
export interface PatternEnd {
  slug: string;
  topic: string;
  title: string;
  card?: PatternCard;
  steps: Record<string, { id: string; title: string; part: string }>;
}

/**
 * Every lesson the quiz's answers can reach, keyed by the slug the quiz names it by, with just the steps it links to.
 * Built on the server, so the quiz page doesn't download the lessons themselves.
 */
export function patternEnds(): Record<string, PatternEnd> {
  const ends: Record<string, PatternEnd> = {};
  for (const q of WHICH_PATTERN) {
    for (const a of [q.yes, q.no]) {
      if (typeof a === "string") continue;
      const lesson = getDsaLesson(a.lesson);
      const step = lesson?.steps.find((s) => s.id === a.step);
      if (!lesson || !step) throw new Error(`"Which pattern?" ends at ${a.lesson}#${a.step}, which isn't a lesson step`);
      ends[a.lesson] ??= { slug: lesson.slug, topic: lesson.topic, title: lesson.title, ...(lesson.card ? { card: lesson.card } : {}), steps: {} };
      ends[a.lesson]!.steps[step.id] = { id: step.id, title: step.title, part: step.part };
    }
  }
  return ends;
}
