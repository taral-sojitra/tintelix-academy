import type { Attempt, AttemptSource, CardState, LessonProgress } from "./index";

/** Everything the store holds, as plain records: what a backup carries and what combining works on. */
export interface StoreSnapshot {
  progress: LessonProgress[];
  prefs: { key: string; value: unknown }[];
  attempts: Attempt[];
  cards: CardState[];
}

/** The backup format this site writes; a file with a higher number came from a newer site. */
export const BACKUP_VERSION = 1;

/** Why a file can't be restored. */
export type BackupProblem = "not-backup" | "newer" | "damaged";

/** A snapshot as the text of a backup file: pretty-printed JSON, so a learner can open and read it. */
export function toBackupFile(s: StoreSnapshot, exportedAt: Date): string {
  return JSON.stringify({ app: "tintelix", kind: "progress-backup", version: BACKUP_VERSION, exportedAt: exportedAt.toISOString(), progress: s.progress, prefs: s.prefs, attempts: s.attempts, cards: s.cards }, null, 2);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStep = (v: unknown, min: number): v is number => Number.isInteger(v) && (v as number) >= min;
const SOURCES: readonly AttemptSource[] = ["practice", "task", "predict"];

function progressOf(o: unknown): LessonProgress | null {
  if (!isObj(o) || !isStr(o.lessonId) || o.lessonId === "" || !isStep(o.furthestStep, 0) || !isStep(o.lastStep, 0) || typeof o.done !== "boolean" || !isStr(o.updatedAt)) return null;
  if (o.walkStep !== undefined && !isStep(o.walkStep, -1)) return null;
  const p: LessonProgress = { lessonId: o.lessonId, furthestStep: o.furthestStep, lastStep: o.lastStep, done: o.done, updatedAt: o.updatedAt };
  if (o.walkStep !== undefined) p.walkStep = o.walkStep as number;
  return p;
}

function attemptOf(o: unknown): Attempt | null {
  if (!isObj(o) || !isStr(o.questionId) || !SOURCES.includes(o.source as AttemptSource) || !isStr(o.at) || typeof o.correct !== "boolean" || !isNum(o.ms) || typeof o.synced !== "boolean") return null;
  return { questionId: o.questionId, source: o.source as AttemptSource, answer: o.answer, correct: o.correct, ms: o.ms, at: o.at, synced: o.synced };
}

function cardOf(o: unknown): CardState | null {
  if (!isObj(o)) return null;
  const { questionId, lessonId, subject, topic, due, level, stability, difficulty, elapsedDays, scheduledDays, reps, lapses, state, lastReview } = o;
  if (![questionId, lessonId, subject, topic, due].every(isStr)) return null;
  if (![level, stability, difficulty, elapsedDays, scheduledDays, reps, lapses, state].every(isNum)) return null;
  if (lastReview !== null && !isStr(lastReview)) return null;
  return { questionId, lessonId, subject, topic, level, due, stability, difficulty, elapsedDays, scheduledDays, reps, lapses, state, lastReview } as CardState;
}

const isDate = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));

/**
 * Whether a preference the site reads back has the shape its reader expects: lists of task or problem ids, maps of
 * step to chosen option, the daily count of new cards, the last backup's date. Lab builds are checked by Lab as they
 * load, and anything else is left as it is.
 */
function prefShapeOk(key: string, value: unknown): boolean {
  if (/^(sql|api|linux)-tasks:/.test(key) || key === "dsa.leetcode") return Array.isArray(value) && value.every(isStr);
  if (key.startsWith("dsa.predict.")) return isObj(value) && Object.values(value).every((v) => Number.isInteger(v));
  if (key === "backup.last") return isDate(value);
  if (key === "practice.new") return isObj(value) && isStr(value.day) && isNum(value.count);
  return true;
}

function prefOf(o: unknown): { key: string; value: unknown } | null {
  if (!isObj(o) || !isStr(o.key) || o.key === "" || !("value" in o) || !prefShapeOk(o.key, o.value)) return null;
  return { key: o.key, value: o.value };
}

/** Every record of a list in the shape asked for, or null when it isn't a list or any record is wrong. */
function all<T>(list: unknown, of: (o: unknown) => T | null): T[] | null {
  if (!Array.isArray(list)) return null;
  const out: T[] = [];
  for (const item of list) {
    const r = of(item);
    if (!r) return null;
    out.push(r);
  }
  return out;
}

/**
 * A backup file's snapshot, or why it can't be used: not a Tintelix backup at all, from a newer site, or damaged
 * (any record in the wrong shape). Fields this site doesn't know are dropped.
 */
export function readBackup(text: string): { ok: true; snapshot: StoreSnapshot; exportedAt: string } | { ok: false; reason: BackupProblem } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "not-backup" };
  }
  if (!isObj(data) || data.app !== "tintelix" || data.kind !== "progress-backup") return { ok: false, reason: "not-backup" };
  if (isNum(data.version) && data.version > BACKUP_VERSION) return { ok: false, reason: "newer" };
  if (data.version !== BACKUP_VERSION || !isDate(data.exportedAt)) return { ok: false, reason: "damaged" };
  const progress = all(data.progress, progressOf);
  const prefs = all(data.prefs, prefOf);
  const attempts = all(data.attempts, attemptOf);
  const cards = all(data.cards, cardOf);
  if (!progress || !prefs || !attempts || !cards) return { ok: false, reason: "damaged" };
  return { ok: true, snapshot: { progress, prefs, attempts, cards }, exportedAt: data.exportedAt };
}
