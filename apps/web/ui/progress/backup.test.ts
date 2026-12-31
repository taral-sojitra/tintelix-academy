// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openStore, readBackup, type StoreSnapshot } from "@tintelix/store";
import { BACKUP_PREF, backupFileName, downloadBackup, needsBackup, progressCounts } from "./backup";

const empty = (): StoreSnapshot => ({ progress: [], prefs: [], attempts: [], cards: [] });
const lesson = (lessonId: string, done = false) => ({ lessonId, furthestStep: 1, lastStep: 1, done, updatedAt: "2026-12-30T10:00:00.000Z" });
const card = (questionId: string) => ({ questionId, lessonId: "x", subject: "SQL", topic: "t", level: 1, due: "2027-01-01T00:00:00.000Z", stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0, state: 2, lastReview: null });
const answer = (questionId: string) => ({ questionId, source: "practice" as const, answer: 1, correct: true, ms: 1, at: "2026-12-30T10:00:00.000Z", synced: false });

describe("the progress page's helpers", () => {
  it("counts lessons, cards, answers and Lab builds", () => {
    const s: StoreSnapshot = {
      progress: [lesson("a", true), lesson("b")],
      cards: [card("c1"), card("c2"), card("c3")],
      attempts: [answer("c1"), answer("c2"), answer("c3"), answer("c1")],
      prefs: [
        { key: "lab:recipe-rush", value: {} },
        { key: "lab-free", value: {} },
        { key: "lab-stash:x", value: {} },
        { key: "dsa.lang", value: "py" },
        { key: BACKUP_PREF, value: "2026-12-29T00:00:00.000Z" },
      ],
    };
    expect(progressCounts(s)).toEqual({ started: 2, finished: 1, cards: 3, answers: 4, builds: 2, lastBackup: "2026-12-29T00:00:00.000Z" });
    expect(progressCounts(empty()).lastBackup).toBeNull();
    expect(progressCounts({ ...empty(), prefs: [{ key: BACKUP_PREF, value: 5 }] }).lastBackup).toBeNull();
  });

  it("names the file by the local date", () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 30))).toBe("tintelix-progress-2026-01-05.json");
    expect(backupFileName(new Date(2026, 11, 31, 0, 5))).toBe("tintelix-progress-2026-12-31.json");
  });

  it("downloads the whole store and remembers when", async () => {
    const store = openStore(new IDBFactory());
    await store.saveStep("sql-select", 1, 4);
    await store.putCard(card("c1"));
    const before = await store.snapshot();
    const now = new Date(2026, 11, 31, 22, 0);
    const save = vi.fn<(name: string, text: string) => void>();
    expect(await downloadBackup(store, now, save)).toBe("tintelix-progress-2026-12-31.json");
    const [name, text] = save.mock.calls[0]!;
    expect(name).toBe("tintelix-progress-2026-12-31.json");
    const read = readBackup(text);
    expect(read.ok && read.snapshot).toEqual(before);
    expect(await store.getPref(BACKUP_PREF, null)).toBe(now.toISOString());
  });

  it("keeps the file's address for a minute, long enough for Safari to save it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLElement.prototype, "click").mockImplementation(() => {});
    try {
      await downloadBackup(openStore(new IDBFactory()), new Date(2026, 11, 31));
      expect(click).toHaveBeenCalled();
      vi.advanceTimersByTime(40_000);
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(20_000);
      expect(revoke).toHaveBeenCalledWith("blob:x");
    } finally {
      click.mockRestore();
      vi.useRealTimers();
    }
  });

  it("asks for a backup only when there's progress and none in 7 days", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
    const withBackup = (value: unknown): StoreSnapshot => ({ ...empty(), progress: [lesson("a")], prefs: [{ key: BACKUP_PREF, value }] });
    expect(needsBackup(empty(), now)).toBe(false);
    expect(needsBackup({ ...empty(), progress: [lesson("a")] }, now)).toBe(true);
    expect(needsBackup({ ...empty(), cards: [card("c1")] }, now)).toBe(true);
    expect(needsBackup(withBackup(ago(6)), now)).toBe(false);
    expect(needsBackup(withBackup(ago(8)), now)).toBe(true);
    expect(needsBackup(withBackup("not a date"), now)).toBe(true);
    expect(needsBackup(withBackup(42), now)).toBe(true);
  });
});
