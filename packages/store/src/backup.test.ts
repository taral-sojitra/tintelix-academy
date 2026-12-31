import { readBackup, toBackupFile, type StoreSnapshot } from "./backup";

const at = new Date("2026-12-31T17:30:00.000Z");
const snap: StoreSnapshot = {
  progress: [
    { lessonId: "sql-select", furthestStep: 3, lastStep: 2, done: false, updatedAt: "2026-12-30T10:00:00.000Z", walkStep: 4 },
    { lessonId: "caching", furthestStep: 7, lastStep: 7, done: true, updatedAt: "2026-12-29T10:00:00.000Z" },
  ],
  prefs: [
    { key: "sql-tasks:sql-select", value: ["a", "b"] },
    { key: "lab:recipe-rush", value: { design: { parts: [], links: [] }, passed: true, touched: true } },
  ],
  attempts: [{ questionId: "learn:sql-null/not-mumbai", source: "predict", answer: 2, correct: true, ms: 0, at: "2026-12-30T10:01:00.000Z", synced: false }],
  cards: [
    { questionId: "learn:sql-null/not-mumbai", lessonId: "sql-null", subject: "SQL", topic: "NULL", level: 1, due: "2027-01-02T10:00:00.000Z", stability: 2.3, difficulty: 5.1, elapsedDays: 0, scheduledDays: 3, reps: 1, lapses: 0, state: 2, lastReview: "2026-12-30T10:01:00.000Z" },
    { questionId: "q:2", lessonId: "x", subject: "APIs", topic: "y", level: 2, due: "2027-01-01T10:00:00.000Z", stability: 0, difficulty: 0, elapsedDays: 0, scheduledDays: 0, reps: 0, lapses: 0, state: 0, lastReview: null },
  ],
};

const file = (over: Record<string, unknown>) => JSON.stringify({ app: "tintelix", kind: "progress-backup", version: 1, exportedAt: at.toISOString(), progress: [], prefs: [], attempts: [], cards: [], ...over });

describe("the backup file", () => {
  it("writes and reads back the same snapshot", () => {
    const text = toBackupFile(snap, at);
    expect(text).toContain('\n  "app": "tintelix"');
    expect(JSON.parse(text)).toMatchObject({ kind: "progress-backup", version: 1, exportedAt: "2026-12-31T17:30:00.000Z" });
    expect(readBackup(text)).toEqual({ ok: true, snapshot: snap, exportedAt: "2026-12-31T17:30:00.000Z" });
  });

  it("refuses what isn't a backup", () => {
    for (const text of ["", "\u0089PNG\r\n\u001a\n", "x".repeat(1_000_000), "[]", "null", '"tintelix"', '{"app":"other","kind":"progress-backup","version":1}', '{"app":"tintelix","kind":"notes","version":1}']) {
      expect(readBackup(text), text.slice(0, 20)).toEqual({ ok: false, reason: "not-backup" });
    }
  });

  it("says a newer backup is newer", () => {
    expect(readBackup(file({ version: 2 }))).toEqual({ ok: false, reason: "newer" });
  });

  it("calls a wrong record damaged", () => {
    const good = snap.progress[0]!;
    const cases: Record<string, unknown>[] = [
      { progress: [{ ...good, furthestStep: -1 }] },
      { progress: [{ ...good, lessonId: undefined }] },
      { progress: [{ ...good, walkStep: 1.5 }] },
      { progress: [{ ...good, done: "yes" }] },
      { attempts: [{ ...snap.attempts[0], source: "quiz" }] },
      { attempts: [{ ...snap.attempts[0], correct: 1 }] },
      { cards: [{ ...snap.cards[0], lastReview: 5 }] },
      { cards: [{ ...snap.cards[0], reps: "1" }] },
      { prefs: [{ key: "", value: 1 }] },
      { progress: "none" },
      { exportedAt: 12 },
      { version: "1" },
    ];
    for (const c of cases) expect(readBackup(file(c)), JSON.stringify(c).slice(0, 60)).toEqual({ ok: false, reason: "damaged" });
  });

  it("calls a preference the site couldn't read damaged", () => {
    const pref = (key: string, value: unknown) => file({ prefs: [{ key, value }] });
    const bad: [string, unknown][] = [
      ["sql-tasks:sql-select", { a: 1 }],
      ["api-tasks:api-json", "task-1"],
      ["linux-tasks:linux-grep", [1, 2]],
      ["dsa.leetcode", { "two-sum": true }],
      ["dsa.predict.dsa-hashing", "buckets"],
      ["dsa.predict.dsa-hashing", { buckets: 1.5 }],
      ["dsa.predict.dsa-hashing", [1]],
      ["backup.last", "not a date"],
      ["backup.last", 5],
      ["practice.new", null],
      ["practice.new", { day: 3, count: 1 }],
    ];
    for (const [key, value] of bad) expect(readBackup(pref(key, value)), `${key} = ${JSON.stringify(value)}`).toEqual({ ok: false, reason: "damaged" });
    const good: [string, unknown][] = [
      ["sql-tasks:sql-select", ["a", "b"]],
      ["dsa.leetcode", []],
      ["dsa.predict.dsa-hashing", { buckets: 1, "one-pass": 0 }],
      ["backup.last", "2026-12-30T10:00:00.000Z"],
      ["practice.new", { day: "2026-12-31", count: 2 }],
      ["lab:recipe-rush", { anything: "Lab checks its own builds" }],
      ["dsa.lang", "py"],
    ];
    for (const [key, value] of good) expect(readBackup(pref(key, value)).ok, key).toBe(true);
  });

  it("calls a backup with an unreadable date damaged", () => {
    expect(readBackup(file({ exportedAt: "not a date" }))).toEqual({ ok: false, reason: "damaged" });
  });

  it("drops unknown fields", () => {
    const read = readBackup(file({ progress: [{ ...snap.progress[1], extra: "x" }], prefs: [{ key: "dsa.lang", value: "py", note: 1 }] }));
    expect(read.ok && read.snapshot.progress[0]).toEqual(snap.progress[1]);
    expect(read.ok && read.snapshot.prefs[0]).toEqual({ key: "dsa.lang", value: "py" });
  });
});
