import { getSqlLesson } from "@tintelix/content";
import type { LoadedLesson } from "@tintelix/content/lessons";
import { forgetLessonFile, forgetLessonFiles, LessonLoadError, lessonFile, warmLesson } from "./lessonFile";

const select: LoadedLesson = { kind: "sql", lesson: getSqlLesson("select")! };

afterEach(() => forgetLessonFiles());

describe("lessonFile", () => {
  it("returns one promise per key", () => {
    const load = vi.fn(() => Promise.resolve(select));
    const a = lessonFile("sql", "select", load);
    expect(lessonFile("sql", "select", load)).toBe(a);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("marks the promise fulfilled with its value once loaded", async () => {
    const p = lessonFile("sql", "select", () => Promise.resolve(select));
    expect(p.status).toBe("pending");
    await p;
    expect(p.status).toBe("fulfilled");
    expect(p.value).toBe(select);
  });

  it("keeps a failure, so asking again throws it rather than downloading in a loop", async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(select);
    const p = lessonFile("sql", "select", load);
    await expect(p).rejects.toBeInstanceOf(LessonLoadError);
    await expect(p).rejects.toMatchObject({ key: "sql/select", message: "Lesson sql/select didn't load" });
    expect(p.status).toBe("rejected");
    expect(lessonFile("sql", "select", load)).toBe(p);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("downloads again once a failure is forgotten (Try again)", async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(select);
    const p = lessonFile("sql", "select", load);
    await expect(p).rejects.toBeInstanceOf(LessonLoadError);
    forgetLessonFile("sql", "select");
    const again = lessonFile("sql", "select", load);
    expect(again).not.toBe(p);
    await expect(again).resolves.toBe(select);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("forgetting a file that loaded keeps it", async () => {
    const p = lessonFile("sql", "select", () => Promise.resolve(select));
    await p;
    forgetLessonFile("sql", "select");
    expect(lessonFile("sql", "select", () => Promise.resolve(select))).toBe(p);
  });

  it("warming an unknown path loads nothing", () => {
    warmLesson("dsa", "patterns");
    const load = vi.fn(() => Promise.resolve(select));
    lessonFile("dsa", "patterns", load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("warming a lesson starts its file, so the page finds it already on the way", async () => {
    warmLesson("sql", "select");
    const load = vi.fn(() => Promise.resolve(select));
    const p = lessonFile("sql", "select", load);
    expect(load).not.toHaveBeenCalled();
    expect((await p).lesson.id).toBe(select.lesson.id);
  });

  it("a failed early fetch is dropped, so opening the lesson downloads again", async () => {
    vi.resetModules();
    vi.doMock("@tintelix/content/lessons", async (real) => ({ ...(await real<typeof import("@tintelix/content/lessons")>()), loadLesson: vi.fn().mockRejectedValue(new TypeError("offline")) }));
    const fresh = await import("./lessonFile");
    fresh.warmLesson("sql", "select");
    const warm = fresh.lessonFile("sql", "select");
    await expect(warm).rejects.toBeInstanceOf(fresh.LessonLoadError);
    await Promise.resolve();
    const load = vi.fn(() => Promise.resolve(select));
    const visit = fresh.lessonFile("sql", "select", load);
    expect(visit).not.toBe(warm);
    expect(load).toHaveBeenCalledTimes(1);
    vi.doUnmock("@tintelix/content/lessons");
    vi.resetModules();
  });
});
