import { dueToday, pickNew } from "@tintelix/practice/due";
import type { LessonProgress, Store } from "@tintelix/store";

/** The pref that counts today's new questions: `{ day: "YYYY-MM-DD", count }`. */
export const NEW_PREF = "practice.new";

/** A local day, as the new-question count keys it. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * What counting due cards needs to know about the content, small enough to hand from the server to Home: each bank
 * question with its lesson and step position (in site order: subject, module, lesson, step), and every card id that
 * still has content.
 */
export interface PracticeIndex {
  questions: { id: string; lesson: string; at: number }[];
  cards: string[];
  /** Lessons whose questions sit on walkthrough steps (APIs, SQL, Linux): their progress is the walkthrough's. */
  walk: string[];
}

/**
 * How far the learner has got in each lesson, as question positions count it. A walkthrough lesson reads its
 * walkthrough step, not its tasks; once every task is done it counts as walked to the end, since the walkthrough
 * comes first (and learners who finished before the walkthrough step was saved have none).
 */
export function furthestByLesson(progress: LessonProgress[], walk: ReadonlySet<string>): Map<string, number> {
  return new Map(progress.map((p) => [p.lessonId, walk.has(p.lessonId) ? (p.done ? Number.POSITIVE_INFINITY : (p.walkStep ?? -1)) : p.furthestStep]));
}

/** Today's new bank questions: unseen, on steps the learner has reached, within what's left of today's limit. */
export function freshQuestions(index: PracticeIndex, seen: ReadonlySet<string>, furthest: ReadonlyMap<string, number>, introduced: number) {
  return pickNew(index.questions, seen, (q) => (furthest.get(q.lesson) ?? -1) >= q.at, introduced);
}

/** How many cards are due today, new ones included: 0 when this browser can't keep answers. */
export async function countDue(store: Store, index: PracticeIndex, now: Date): Promise<number> {
  const [available, cards, progress, newPref] = await Promise.all([store.available(), store.allCards(), store.allProgress(), store.getPref(NEW_PREF, { day: "", count: 0 })]);
  if (!available) return 0;
  const known = new Set(index.cards);
  const furthest = furthestByLesson(progress, new Set(index.walk));
  const introduced = newPref.day === dayKey(now) ? newPref.count : 0;
  const due = dueToday(cards, now).filter((c) => known.has(c.questionId)).length;
  return due + freshQuestions(index, new Set(cards.map((c) => c.questionId)), furthest, introduced).length;
}
