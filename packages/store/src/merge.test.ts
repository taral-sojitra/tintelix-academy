import type { StoreSnapshot } from "./backup";
import type { Attempt, CardState, LessonProgress } from "./index";
import { mergeSnapshots } from "./merge";

const empty = (): StoreSnapshot => ({ progress: [], prefs: [], attempts: [], cards: [] });
const lesson = (over: Partial<LessonProgress>): LessonProgress => ({ lessonId: "sql-select", furthestStep: 0, lastStep: 0, done: false, updatedAt: "2026-12-30T10:00:00.000Z", ...over });
const card = (over: Partial<CardState>): CardState => ({ questionId: "q:1", lessonId: "x", subject: "SQL", topic: "t", level: 1, due: "2027-01-01T00:00:00.000Z", stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0, state: 2, lastReview: "2026-12-30T10:00:00.000Z", ...over });
const answer = (over: Partial<Attempt>): Attempt => ({ questionId: "q:1", source: "practice", answer: 1, correct: true, ms: 900, at: "2026-12-30T10:00:00.000Z", synced: false, ...over });
const prefs = (s: StoreSnapshot) => Object.fromEntries(s.prefs.map((p) => [p.key, p.value]));

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

describe("combining a backup into this browser", () => {
  it("keeps everything that is only on one side", () => {
    const here = { ...empty(), progress: [lesson({ lessonId: "a" })], cards: [card({ questionId: "c1" })], prefs: [{ key: "dsa.lang", value: "py" }], attempts: [answer({ questionId: "c1" })] };
    const backup = { ...empty(), progress: [lesson({ lessonId: "b" })], cards: [card({ questionId: "c2" })], prefs: [{ key: "lab-free", value: { parts: [] } }], attempts: [answer({ questionId: "c2" })] };
    const out = mergeSnapshots(here, backup);
    expect(out.progress.map((p) => p.lessonId).sort()).toEqual(["a", "b"]);
    expect(out.cards.map((c) => c.questionId).sort()).toEqual(["c1", "c2"]);
    expect(prefs(out)).toEqual({ "dsa.lang": "py", "lab-free": { parts: [] } });
    expect(out.attempts.map((a) => a.questionId)).toEqual(["c1", "c2"]);
  });

  it("combines a lesson on both sides", () => {
    const here = { ...empty(), progress: [lesson({ furthestStep: 3, lastStep: 1, done: false, updatedAt: "2026-12-30T10:00:00.000Z", walkStep: 2 })] };
    const backup = { ...empty(), progress: [lesson({ furthestStep: 5, lastStep: 4, done: true, updatedAt: "2026-12-31T10:00:00.000Z" })] };
    expect(mergeSnapshots(here, backup).progress).toEqual([{ lessonId: "sql-select", furthestStep: 5, lastStep: 4, done: true, updatedAt: "2026-12-31T10:00:00.000Z", walkStep: 2 }]);
    const tie = mergeSnapshots({ ...empty(), progress: [lesson({ lastStep: 1, walkStep: 1 })] }, { ...empty(), progress: [lesson({ lastStep: 6, furthestStep: 6, walkStep: 3 })] });
    expect(tie.progress[0]).toMatchObject({ lastStep: 1, furthestStep: 6, walkStep: 3 });
    const neither = mergeSnapshots({ ...empty(), progress: [lesson({})] }, { ...empty(), progress: [lesson({ furthestStep: 2 })] });
    expect("walkStep" in neither.progress[0]!).toBe(false);
  });

  it("keeps the more practised card", () => {
    const pick = (a: Partial<CardState>, b: Partial<CardState>) => mergeSnapshots({ ...empty(), cards: [card({ ...a, topic: "here" })] }, { ...empty(), cards: [card({ ...b, topic: "backup" })] }).cards[0]!.topic;
    expect(pick({ reps: 2 }, { reps: 3 })).toBe("backup");
    expect(pick({ reps: 4 }, { reps: 3 })).toBe("here");
    expect(pick({ lastReview: "2026-12-29T00:00:00.000Z" }, { lastReview: "2026-12-30T00:00:00.000Z" })).toBe("backup");
    expect(pick({ lastReview: null }, { lastReview: "2026-12-01T00:00:00.000Z" })).toBe("backup");
    expect(pick({ lastReview: "2026-12-01T00:00:00.000Z" }, { lastReview: null })).toBe("here");
    expect(pick({}, {})).toBe("here");
  });

  it("adds only answers this browser doesn't have", () => {
    const a = answer({ questionId: "q:1", answer: { rows: [1, 2] } });
    const b = answer({ questionId: "q:2" });
    const c = answer({ questionId: "q:3", source: "task" });
    const here = { ...empty(), attempts: [a, b] };
    const backup = { ...empty(), attempts: [c, { ...a, answer: { rows: [1, 2] }, synced: true }, { ...b, at: "2026-12-31T00:00:00.000Z" }, b] };
    const out = mergeSnapshots(here, backup);
    expect(out.attempts).toEqual([a, b, c, { ...b, at: "2026-12-31T00:00:00.000Z" }]);
  });

  it("joins task lists and LeetCode ticks, this browser's first", () => {
    const keys = ["sql-tasks:sql-select", "api-tasks:x", "linux-tasks:y", "dsa.leetcode"];
    const out = mergeSnapshots({ ...empty(), prefs: keys.map((key) => ({ key, value: ["a", "b"] })) }, { ...empty(), prefs: keys.map((key) => ({ key, value: ["b", "c"] })) });
    for (const key of keys) expect(prefs(out)[key], key).toEqual(["a", "b", "c"]);
  });

  it("joins prediction maps, keeping this browser's answer", () => {
    const out = mergeSnapshots({ ...empty(), prefs: [{ key: "dsa.predict.dsa-hashing", value: { buckets: 1 } }] }, { ...empty(), prefs: [{ key: "dsa.predict.dsa-hashing", value: { buckets: 0, "one-pass": 2 } }] });
    expect(prefs(out)["dsa.predict.dsa-hashing"]).toEqual({ buckets: 1, "one-pass": 2 });
  });

  it("keeps this browser's value for every other pref", () => {
    const keys = ["lab:recipe-rush", "lab-free", "dsa.lang", "practice.new", "backup.last"];
    const out = mergeSnapshots({ ...empty(), prefs: keys.map((key) => ({ key, value: `here ${key}` })) }, { ...empty(), prefs: keys.map((key) => ({ key, value: `backup ${key}` })) });
    for (const key of keys) expect(prefs(out)[key]).toBe(`here ${key}`);
    const taken = mergeSnapshots(empty(), { ...empty(), prefs: keys.map((key) => ({ key, value: `backup ${key}` })) });
    for (const key of keys) expect(prefs(taken)[key]).toBe(`backup ${key}`);
  });

  it("keeps this browser's value when a list or map has the wrong shape", () => {
    const out = mergeSnapshots(
      { ...empty(), prefs: [{ key: "sql-tasks:x", value: "oops" }, { key: "dsa.predict.z", value: { a: 1 } }, { key: "dsa.leetcode", value: ["p"] }] },
      { ...empty(), prefs: [{ key: "sql-tasks:x", value: ["a"] }, { key: "dsa.predict.z", value: "bad" }, { key: "dsa.leetcode", value: { not: "a list" } }] },
    );
    expect(prefs(out)).toEqual({ "sql-tasks:x": "oops", "dsa.predict.z": { a: 1 }, "dsa.leetcode": ["p"] });
  });

  it("leaves its inputs unchanged", () => {
    const here = deepFreeze({ ...empty(), progress: [lesson({ walkStep: 1 })], prefs: [{ key: "dsa.leetcode", value: ["a"] }, { key: "dsa.predict.z", value: { a: 1 } }], attempts: [answer({})], cards: [card({})] });
    const backup = deepFreeze({ ...empty(), progress: [lesson({ furthestStep: 4 })], prefs: [{ key: "dsa.leetcode", value: ["b"] }, { key: "dsa.predict.z", value: { b: 2 } }], attempts: [answer({ questionId: "q:9" })], cards: [card({ reps: 5 })] });
    expect(() => mergeSnapshots(here, backup)).not.toThrow();
  });
});
