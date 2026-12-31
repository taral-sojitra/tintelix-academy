import type { StoreSnapshot } from "./backup";
import type { Attempt, CardState, LessonProgress } from "./index";

/** Prefs that are lists of ids (done tasks, ticked problems): combining joins them. */
const LIST_PREF = /^(sql|api|linux)-tasks:|^dsa\.leetcode$/;
/** Prefs that are maps of step to chosen answer (DSA predictions): combining joins them, keeping this browser's answers. */
const MAP_PREF = /^dsa\.predict\./;

const isAnswerMap = (v: unknown): v is Record<string, number> => v !== null && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "number");

function lessonOf(here: LessonProgress, backup: LessonProgress): LessonProgress {
  const newer = backup.updatedAt > here.updatedAt ? backup : here;
  const out: LessonProgress = { lessonId: here.lessonId, furthestStep: Math.max(here.furthestStep, backup.furthestStep), lastStep: newer.lastStep, done: here.done || backup.done, updatedAt: newer.updatedAt };
  const walks = [here.walkStep, backup.walkStep].filter((w): w is number => w !== undefined);
  if (walks.length > 0) out.walkStep = Math.max(...walks);
  return out;
}

function cardOf(here: CardState, backup: CardState): CardState {
  if (backup.reps !== here.reps) return backup.reps > here.reps ? backup : here;
  if ((backup.lastReview ?? "") > (here.lastReview ?? "")) return backup;
  return here;
}

function prefOf(key: string, here: unknown, backup: unknown): unknown {
  if (LIST_PREF.test(key) && Array.isArray(here) && Array.isArray(backup)) {
    const seen = new Set(here.map((x) => JSON.stringify(x)));
    return [...here, ...backup.filter((x) => !seen.has(JSON.stringify(x)) && seen.add(JSON.stringify(x)))];
  }
  if (MAP_PREF.test(key) && isAnswerMap(here) && isAnswerMap(backup)) return { ...backup, ...here };
  return here;
}

/** One answer's identity: the same question, from the same place, at the same moment, with the same answer. */
const attemptKey = (a: Attempt) => JSON.stringify([a.questionId, a.source, a.at, a.answer ?? null]);

/**
 * This browser's records with a backup combined in, so nothing on either side is lost: a lesson keeps its further step,
 * a card its more practised state, every answer is kept once, task lists and prediction maps are joined, and any other
 * preference this browser already has stays as it is. `attempts` is this browser's, then the backup's new ones.
 */
export function mergeSnapshots(here: StoreSnapshot, backup: StoreSnapshot): StoreSnapshot {
  const progress = new Map(here.progress.map((p) => [p.lessonId, p]));
  for (const p of backup.progress) {
    const mine = progress.get(p.lessonId);
    progress.set(p.lessonId, mine ? lessonOf(mine, p) : p);
  }
  const cards = new Map(here.cards.map((c) => [c.questionId, c]));
  for (const c of backup.cards) {
    const mine = cards.get(c.questionId);
    cards.set(c.questionId, mine ? cardOf(mine, c) : c);
  }
  const prefs = new Map(here.prefs.map((p) => [p.key, p.value]));
  for (const p of backup.prefs) prefs.set(p.key, prefs.has(p.key) ? prefOf(p.key, prefs.get(p.key), p.value) : p.value);
  const seen = new Set(here.attempts.map(attemptKey));
  const added: Attempt[] = [];
  for (const a of backup.attempts) {
    const k = attemptKey(a);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push(a);
  }
  return {
    progress: [...progress.values()],
    prefs: [...prefs].map(([key, value]) => ({ key, value })),
    attempts: [...here.attempts, ...added],
    cards: [...cards.values()],
  };
}
