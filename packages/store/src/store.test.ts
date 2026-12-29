import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openStore } from "./index";

const fresh = () => openStore(new IDBFactory());

describe("openStore", () => {
  it("saves a step and reads it back", async () => {
    const s = fresh();
    await s.saveStep("caching", 2, 6);
    expect(await s.getProgress("caching")).toMatchObject({ lessonId: "caching", lastStep: 2, furthestStep: 2, done: false });
  });

  it("keeps a walkthrough's furthest step beside tasks progress, never lowering it", async () => {
    const s = fresh();
    await s.saveStep("api-rest", 1, 4);
    await s.saveWalkStep("api-rest", 3);
    await s.saveWalkStep("api-rest", 1);
    expect(await s.getProgress("api-rest")).toMatchObject({ walkStep: 3, lastStep: 1, furthestStep: 1, done: false });
    await s.saveStep("api-rest", 3, 4);
    expect(await s.getProgress("api-rest")).toMatchObject({ walkStep: 3, furthestStep: 3, done: true });
  });

  it("keeps every other field of a lesson's record when saving its walkthrough step", async () => {
    const factory = new IDBFactory();
    const s = openStore(factory);
    await s.saveStep("api-rest", 1, 4);
    // A field a later version of the site might add, written straight to the database.
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = factory.open("tintelix");
      r.onsuccess = () => resolve(r.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction("progress", "readwrite");
      const store = tx.objectStore("progress");
      const get = store.get("api-rest");
      get.onsuccess = () => store.put({ ...get.result, notes: "kept" });
      tx.oncomplete = () => resolve();
    });
    db.close();
    await s.saveWalkStep("api-rest", 2);
    expect(await s.getProgress("api-rest")).toMatchObject({ notes: "kept", walkStep: 2, lastStep: 1 });
  });

  it("starts a walkthrough's record as opening a lesson does", async () => {
    const s = fresh();
    await s.saveWalkStep("api-json", 2);
    expect(await s.getProgress("api-json")).toMatchObject({ lessonId: "api-json", walkStep: 2, lastStep: 0, furthestStep: 0, done: false });
  });

  it("never lowers the furthest step", async () => {
    const s = fresh();
    await s.saveStep("caching", 4, 6);
    await s.saveStep("caching", 1, 6);
    expect(await s.getProgress("caching")).toMatchObject({ lastStep: 1, furthestStep: 4 });
  });

  it("marks a lesson done on its last step, and keeps it done", async () => {
    const s = fresh();
    await s.saveStep("caching", 5, 6);
    await s.saveStep("caching", 0, 6);
    expect((await s.getProgress("caching"))?.done).toBe(true);
  });

  it("lists every lesson's progress", async () => {
    const s = fresh();
    await s.saveStep("caching", 1, 6);
    await s.saveStep("cdn", 0, 5);
    expect((await s.allProgress()).map((p) => p.lessonId).sort()).toEqual(["caching", "cdn"]);
  });

  it("returns null for a lesson never opened", async () => {
    expect(await fresh().getProgress("nope")).toBeNull();
  });

  it("round-trips prefs and falls back when unset", async () => {
    const s = fresh();
    expect(await s.getPref("theme", "warm")).toBe("warm");
    await s.setPref("theme", "blueprint");
    expect(await s.getPref("theme", "warm")).toBe("blueprint");
  });

  it("keeps working when IndexedDB is missing", async () => {
    const s = openStore(null);
    await expect(s.saveStep("caching", 1, 6)).resolves.toBeUndefined();
    await expect(s.setPref("theme", "x")).resolves.toBeUndefined();
    expect(await s.getProgress("caching")).toBeNull();
    expect(await s.allProgress()).toEqual([]);
    expect(await s.getPref("theme", "warm")).toBe("warm");
  });

  it("keeps working when opening the database throws", async () => {
    const broken = { open: () => { throw new DOMException("blocked", "SecurityError"); } } as unknown as IDBFactory;
    const s = openStore(broken);
    await expect(s.saveStep("caching", 1, 6)).resolves.toBeUndefined();
    expect(await s.getProgress("caching")).toBeNull();
    expect(await s.getPref("theme", "warm")).toBe("warm");
  });

  it("keeps working when even reading the indexedDB global throws (Firefox with storage blocked)", async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
    try {
      const s = openStore();
      await expect(s.saveStep("caching", 1, 6)).resolves.toBeUndefined();
      expect(await s.getProgress("caching")).toBeNull();
    } finally {
      if (saved) Object.defineProperty(globalThis, "indexedDB", saved);
    }
  });

  it("gives up on a database that never opens, so the lesson can still start", { timeout: 1000 }, async () => {
    const NeverOpens = (globalThis as unknown as { IDBOpenDBRequest: new () => IDBOpenDBRequest }).IDBOpenDBRequest;
    const hung = { open: () => new NeverOpens() } as unknown as IDBFactory;
    const s = openStore(hung, { openTimeoutMs: 20 });
    expect(await s.getProgress("caching")).toBeNull();
    await expect(s.saveStep("caching", 1, 6)).resolves.toBeUndefined();
  });

  it("closes its connection when a newer version of the site upgrades the database", async () => {
    const factory = new IDBFactory();
    const s = openStore(factory);
    await s.saveStep("caching", 1, 6);
    const outcome = await new Promise<string>((resolve) => {
      const req = factory.open("tintelix", 2);
      req.onblocked = () => resolve("blocked");
      req.onsuccess = () => {
        req.result.close();
        resolve("upgraded");
      };
    });
    expect(outcome).toBe("upgraded");
  });
});

describe("Practice's data (version 2)", () => {
  const card = (due: string) => ({ questionId: "q:a", lessonId: "l", subject: "s", topic: "t", level: 1, due, stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0, state: 2, lastReview: null });
  const attempt = (questionId: string) => ({ questionId, source: "practice" as const, answer: 1, correct: true, ms: 900, at: "2026-12-27T10:00:00.000Z", synced: false });

  it("upgrades a version 1 database and keeps its progress and prefs", async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const req = factory.open("tintelix", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("progress", { keyPath: "lessonId" });
        req.result.createObjectStore("prefs", { keyPath: "key" });
      };
      req.onsuccess = () => {
        const tx = req.result.transaction(["progress", "prefs"], "readwrite");
        tx.objectStore("progress").put({ lessonId: "caching", lastStep: 3, furthestStep: 3, done: false, updatedAt: "2026-12-01T00:00:00.000Z" });
        tx.objectStore("prefs").put({ key: "theme", value: "dark" });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
      };
      req.onerror = () => reject(req.error);
    });
    const s = openStore(factory);
    expect(await s.getProgress("caching")).toMatchObject({ furthestStep: 3 });
    expect(await s.getPref("theme", "light")).toBe("dark");
    expect(await s.allCards()).toEqual([]);
  });

  it("keeps attempts in order and cards by id", async () => {
    const s = fresh();
    await s.addAttempt(attempt("q:a"));
    await s.addAttempt(attempt("q:b"));
    expect((await s.allAttempts()).map((a) => a.questionId)).toEqual(["q:a", "q:b"]);
    await s.putCard(card("2026-12-28T00:00:00.000Z"));
    await s.putCard(card("2026-12-30T00:00:00.000Z"));
    expect((await s.getCard("q:a"))?.due).toBe("2026-12-30T00:00:00.000Z");
    expect(await s.allCards()).toHaveLength(1);
  });

  it("says whether it can keep data", async () => {
    expect(await openStore(null).available()).toBe(false);
    expect(await fresh().available()).toBe(true);
  });

  it("with no storage, the new reads are empty and writes do nothing", async () => {
    const s = openStore(null);
    await s.addAttempt(attempt("q:a"));
    await s.putCard(card("2026-12-28T00:00:00.000Z"));
    expect(await s.allAttempts()).toEqual([]);
    expect(await s.allCards()).toEqual([]);
    expect(await s.getCard("q:a")).toBeNull();
  });

  it("reads several prefs at once, with the fallback for missing ones", async () => {
    const s = fresh();
    await s.setPref("sql-tasks:a", ["one"]);
    await s.setPref("sql-tasks:c", ["two", "three"]);
    expect(await s.getPrefs(["sql-tasks:a", "sql-tasks:b", "sql-tasks:c"], [] as string[])).toEqual([["one"], [], ["two", "three"]]);
    expect(await s.getPrefs([], [])).toEqual([]);
  });
});
