import { getSqlLesson } from "@tintelix/content";
import type { LoadedLesson } from "@tintelix/content/lessons";
import { forgetLessonFiles, LessonLoadError, lessonFile, warmLesson } from "./lessonFile";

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

  it("marks a failure as a LessonLoadError, drops it, and loads again on the next call", async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(select);
    const p = lessonFile("sql", "select", load);
    await expect(p).rejects.toBeInstanceOf(LessonLoadError);
    await expect(p).rejects.toMatchObject({ key: "sql/select", message: "Lesson sql/select didn't load" });
    expect(p.status).toBe("rejected");
    const again = lessonFile("sql", "select", load);
    expect(again).not.toBe(p);
    await expect(again).resolves.toBe(select);
    expect(load).toHaveBeenCalledTimes(2);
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
    expect((await p).lesson).toBe(select.lesson);
  });
});
