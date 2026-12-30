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
  /**
   * Every bank question and task in site order, as new cards are offered: a lesson's tasks follow its walkthrough
   * questions (a task's `at` counts on past the last step). `pref` marks a task. Home carries this inline, so it
   * holds only what counting needs.
   */
  fresh: FreshEntry[];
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

/** One new-card candidate: a bank question on a step, or a task (`task:<lesson>/<task>`) once its lesson lists it as solved. */
export interface FreshEntry {
  card: string;
  lesson: string;
  at: number;
  pref?: string;
  /** More steps it waits for, as [lesson, step index]: a Spot the pattern card waits for every lesson it offers. */
  also?: [string, number][];
}

/** Which tasks each pref lists as solved: the pref key, then its task ids. */
export type Solved = ReadonlyMap<string, readonly string[]>;

/** The prefs that list solved tasks, once each, in index order. */
export const solvedPrefs = (index: PracticeIndex) => [...new Set(index.fresh.flatMap((f) => (f.pref ? [f.pref] : [])))];

/** Reads which tasks the learner has solved, one read for every lesson. */
export async function readSolved(store: Store, index: PracticeIndex): Promise<Solved> {
  const keys = solvedPrefs(index);
  const lists = await store.getPrefs<string[]>(keys, []);
  return new Map(keys.map((k, i) => [k, Array.isArray(lists[i]) ? lists[i]! : []]));
}

/** Whether a candidate is unlocked: a question once its step (and any `also` step) is reached, a task once it's solved. */
export const unlocked = (f: FreshEntry, furthest: ReadonlyMap<string, number>, solved: Solved) => {
  if (f.pref) return (solved.get(f.pref) ?? []).includes(f.card.slice(f.card.indexOf("/") + 1));
  const reached = (lesson: string, at: number) => (furthest.get(lesson) ?? -1) >= at;
  return reached(f.lesson, f.at) && (f.also ?? []).every(([lesson, at]) => reached(lesson, at));
};

/** Today's new cards, by card id: unseen, unlocked, in site order, within what's left of today's limit. */
export function freshCards(index: PracticeIndex, seen: ReadonlySet<string>, furthest: ReadonlyMap<string, number>, solved: Solved, introduced: number): string[] {
  const entries = index.fresh.map((f) => ({ ...f, id: f.card }));
  return pickNew(entries, seen, (f) => unlocked(f, furthest, solved), introduced, undefined, (f) => f.card).map((f) => f.card);
}

/** How many cards are due today, new ones included: 0 when this browser can't keep answers. */
export async function countDue(store: Store, index: PracticeIndex, now: Date): Promise<number> {
  const [available, cards, progress, newPref, solved] = await Promise.all([store.available(), store.allCards(), store.allProgress(), store.getPref(NEW_PREF, { day: "", count: 0 }), readSolved(store, index)]);
  if (!available) return 0;
  const known = new Set(index.cards);
  const furthest = furthestByLesson(progress, new Set(index.walk));
  const introduced = newPref.day === dayKey(now) ? newPref.count : 0;
  const due = dueToday(cards, now).filter((c) => known.has(c.questionId)).length;
  return due + freshCards(index, new Set(cards.map((c) => c.questionId)), furthest, solved, introduced).length;
}
