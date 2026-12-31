import { wrap, type DBSchema, type IDBPDatabase } from "idb";
import type { StoreSnapshot } from "./backup";
import { mergeSnapshots } from "./merge";

export interface LessonProgress {
  lessonId: string;
  furthestStep: number;
  lastStep: number;
  done: boolean;
  updatedAt: string;
  /** A walkthrough lesson's furthest walkthrough step (APIs, SQL, Linux), kept beside its tasks progress. */
  walkStep?: number;
}

/** Where an answer came from: a Practice session, a lesson task, or a lesson's prediction. */
export type AttemptSource = "practice" | "task" | "predict";

/** One answer, kept as the LLD's attempt record so it can be synced later. */
export interface Attempt {
  questionId: string;
  source: AttemptSource;
  answer: unknown;
  correct: boolean;
  ms: number;
  at: string;
  synced: boolean;
}

/** A review card: the FSRS state of one question, with what Practice groups it by. Dates are ISO strings. */
export interface CardState {
  questionId: string;
  lessonId: string;
  subject: string;
  topic: string;
  level: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: number;
  lastReview: string | null;
}

export interface Store {
  /** True when this browser can keep data; false when storage is missing or blocked. */
  available(): Promise<boolean>;
  getProgress(id: string): Promise<LessonProgress | null>;
  allProgress(): Promise<LessonProgress[]>;
  saveStep(id: string, step: number, total: number): Promise<void>;
  /** Records the walkthrough step reached, never lowering it, and leaves tasks progress alone. */
  saveWalkStep(id: string, step: number): Promise<void>;
  getPref<T>(key: string, fallback: T): Promise<T>;
  /** Several prefs in one read, in the order asked, each missing one as the fallback. */
  getPrefs<T>(keys: string[], fallback: T): Promise<T[]>;
  setPref(key: string, value: unknown): Promise<void>;
  addAttempt(a: Attempt): Promise<void>;
  /** Every attempt, oldest first. */
  allAttempts(): Promise<Attempt[]>;
  getCard(id: string): Promise<CardState | null>;
  putCard(c: CardState): Promise<void>;
  allCards(): Promise<CardState[]>;
  /** Everything the store holds, read at one moment; empty when storage is missing. */
  snapshot(): Promise<StoreSnapshot>;
  /** Combines a backup in (see `mergeSnapshots`), all of it or none: false when storage is missing or the write fails. */
  mergeIn(backup: StoreSnapshot): Promise<boolean>;
  /** Clears progress, preferences, attempts and cards, all of it or none: false when storage is missing or it fails. */
  clearAll(): Promise<boolean>;
}

interface TintelixDB extends DBSchema {
  progress: { key: string; value: LessonProgress };
  prefs: { key: string; value: { key: string; value: unknown } };
  attempts: { key: number; value: Attempt; indexes: { questionId: string } };
  cards: { key: string; value: CardState };
}

const DB_NAME = "tintelix";
const DB_VERSION = 2;

const OPEN_TIMEOUT_MS = 1500;

/** The browser's IndexedDB, or null. Reading the global can itself throw when storage is blocked. */
function globalFactory(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    return null;
  }
}

function open(factory: IDBFactory | null, timeoutMs: number): Promise<IDBPDatabase<TintelixDB> | null> {
  try {
    if (!factory) return Promise.resolve(null);
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("progress")) db.createObjectStore("progress", { keyPath: "lessonId" });
      if (!db.objectStoreNames.contains("prefs")) db.createObjectStore("prefs", { keyPath: "key" });
      if (!db.objectStoreNames.contains("attempts")) db.createObjectStore("attempts", { autoIncrement: true }).createIndex("questionId", "questionId");
      if (!db.objectStoreNames.contains("cards")) db.createObjectStore("cards", { keyPath: "questionId" });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const opened = (wrap(request) as unknown as Promise<IDBPDatabase<TintelixDB>>).then((db) => {
      clearTimeout(timer);
      // A newer version of the site in another tab needs this connection closed to upgrade.
      db.addEventListener("versionchange", () => db.close());
      return db;
    });
    const gaveUp = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    return Promise.race([opened, gaveUp]).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

/**
 * Progress, preferences and Practice's attempts and cards on this device. Storage can be missing or blocked (private browsing,
 * strict settings): then every read returns its empty value and every write quietly does nothing,
 * so lessons still play. A database that has not opened after `openTimeoutMs` counts as missing.
 * Pass `null` to run with no storage at all; leave it out to use the browser's IndexedDB.
 */
export function openStore(factory?: IDBFactory | null, opts: { openTimeoutMs?: number } = {}): Store {
  let dbp: Promise<IDBPDatabase<TintelixDB> | null> | null = null;
  const db = () => (dbp ??= open(factory === undefined ? globalFactory() : factory, opts.openTimeoutMs ?? OPEN_TIMEOUT_MS));
  const safe = async <T>(fallback: T, fn: (d: IDBPDatabase<TintelixDB>) => Promise<T>): Promise<T> => {
    try {
      const d = await db();
      return d ? await fn(d) : fallback;
    } catch {
      return fallback;
    }
  };

  return {
    available: () => safe(false, async () => true),
    getProgress: (id) => safe(null, async (d) => (await d.get("progress", id)) ?? null),
    allProgress: () => safe([], (d) => d.getAll("progress")),
    saveStep: (id, step, total) =>
      safe(undefined, async (d) => {
        const tx = d.transaction("progress", "readwrite");
        const prev = await tx.store.get(id);
        await tx.store.put({
          ...prev,
          lessonId: id,
          lastStep: step,
          furthestStep: Math.max(step, prev?.furthestStep ?? 0),
          done: (prev?.done ?? false) || step >= total - 1,
          updatedAt: new Date().toISOString(),
        });
        await tx.done;
      }),
    saveWalkStep: (id, step) =>
      safe(undefined, async (d) => {
        const tx = d.transaction("progress", "readwrite");
        const prev = await tx.store.get(id);
        await tx.store.put({
          ...prev,
          lessonId: id,
          lastStep: prev?.lastStep ?? 0,
          furthestStep: prev?.furthestStep ?? 0,
          done: prev?.done ?? false,
          updatedAt: new Date().toISOString(),
          walkStep: Math.max(step, prev?.walkStep ?? -1),
        });
        await tx.done;
      }),
    getPref: <T>(key: string, fallback: T) => safe(fallback, async (d) => ((await d.get("prefs", key))?.value as T | undefined) ?? fallback),
    getPrefs: <T>(keys: string[], fallback: T) =>
      safe(
        keys.map(() => fallback),
        async (d) => {
          const tx = d.transaction("prefs");
          const got = await Promise.all(keys.map((k) => tx.store.get(k)));
          await tx.done;
          return got.map((r) => (r?.value as T | undefined) ?? fallback);
        },
      ),
    setPref: (key, value) =>
      safe(undefined, async (d) => {
        await d.put("prefs", { key, value });
      }),
    addAttempt: (a) =>
      safe(undefined, async (d) => {
        await d.add("attempts", a);
      }),
    allAttempts: () => safe([], (d) => d.getAll("attempts")),
    getCard: (id) => safe(null, async (d) => (await d.get("cards", id)) ?? null),
    putCard: (c) =>
      safe(undefined, async (d) => {
        await d.put("cards", c);
      }),
    allCards: () => safe([], (d) => d.getAll("cards")),
    snapshot: () =>
      safe(emptySnapshot(), async (d) => {
        const tx = d.transaction(STORES, "readonly");
        const [progress, prefs, attempts, cards] = await Promise.all([tx.objectStore("progress").getAll(), tx.objectStore("prefs").getAll(), tx.objectStore("attempts").getAll(), tx.objectStore("cards").getAll()]);
        await tx.done;
        return { progress, prefs, attempts, cards };
      }),
    mergeIn: (backup) =>
      safe(false, async (d) => {
        const tx = d.transaction(STORES, "readwrite");
        try {
          const [progress, prefs, attempts, cards] = await Promise.all([tx.objectStore("progress").getAll(), tx.objectStore("prefs").getAll(), tx.objectStore("attempts").getAll(), tx.objectStore("cards").getAll()]);
          const merged = mergeSnapshots({ progress, prefs, attempts, cards }, backup);
          await settled([
            ...merged.progress.map((p) => () => tx.objectStore("progress").put(p)),
            ...merged.prefs.map((p) => () => tx.objectStore("prefs").put(p)),
            ...merged.cards.map((c) => () => tx.objectStore("cards").put(c)),
            ...merged.attempts.slice(attempts.length).map((a) => () => tx.objectStore("attempts").add(a)),
          ]);
          await tx.done;
          return true;
        } catch {
          abort(tx);
          await tx.done.catch(() => {});
          return false;
        }
      }),
    clearAll: () =>
      safe(false, async (d) => {
        const tx = d.transaction(STORES, "readwrite");
        try {
          await settled(STORES.map((name) => () => tx.objectStore(name).clear()));
          await tx.done;
          return true;
        } catch {
          abort(tx);
          await tx.done.catch(() => {});
          return false;
        }
      }),
  };
}

const STORES = ["progress", "prefs", "attempts", "cards"] as const;
const emptySnapshot = (): StoreSnapshot => ({ progress: [], prefs: [], attempts: [], cards: [] });

/**
 * Starts each request, waits for all of them, then throws the first failure. A request can also throw as it starts
 * (a record with no key); then the ones already started are watched too, so none rejects unwatched after a rollback.
 */
async function settled(requests: (() => Promise<unknown>)[]): Promise<void> {
  const started: Promise<unknown>[] = [];
  try {
    for (const start of requests) started.push(start());
  } catch (e) {
    for (const p of started) p.catch(() => {});
    throw e;
  }
  const failed = (await Promise.allSettled(started)).find((r) => r.status === "rejected");
  if (failed) throw (failed as PromiseRejectedResult).reason;
}

/** Rolls back a transaction that is still open; one that already ended has nothing to undo. */
function abort(tx: { abort(): void }): void {
  try {
    tx.abort();
  } catch {
    // Already committed or aborted.
  }
}

export { BACKUP_VERSION, readBackup, toBackupFile, type BackupProblem, type StoreSnapshot } from "./backup";
export { mergeSnapshots } from "./merge";
