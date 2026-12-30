import { describe, expect, it } from "vitest";
import { argsFor, checkValue, parseListing, trace } from "@tintelix/dsa";
import { hasPython, runPyListing, runTsListing } from "@tintelix/dsa/check";
import { bugAlgos, bugQuestions, dsaBugCard, dsaCode, dsaLessons, getDsaLesson, patchListing } from "../index";

/**
 * Find the bug (spec §Build checks; LLD §12): every bug is its lesson's own code with one line changed in each language,
 * and its buggy run must reach that line, then return something other than the correct run's result or stop at the
 * frame limit. Unless it stops, both changed listings are run and must return what the buggy run returns.
 */
const python = hasPython();
const show = (v: unknown) => JSON.stringify(v ?? null);
const bugs = bugQuestions.flatMap((q) => (q.type === "bug" ? [q] : []));

describe("Find the bug", () => {
  it("applies a change found exactly once, on one line, and refuses anything else", () => {
    expect(patchListing("a\nb; // @x\nc", "b; // @x", "B; // @bad")).toBe("a\nB; // @bad\nc");
    expect(() => patchListing("a\na", "a", "b")).toThrow("found 2 times");
    expect(() => patchListing("a", "z", "b")).toThrow("found 0 times");
    expect(() => patchListing("a", "a", "b\nc")).toThrow("one line");
  });

  it("resolves the two pointers bug: line 4 in TypeScript, line 3 in Python", () => {
    const c = dsaBugCard("bug-two-pointers")!;
    expect(c).toMatchObject({ lessonId: "dsa-two-pointers", slug: "two-pointers", run: "pattern", label: "1, 3, 4, 6 → 8", input: { nums: [1, 3, 4, 6], target: 8 } });
    expect(c.lines.ts).toEqual({ bad: 4, wrong: "while (lo <= hi) {", right: "while (lo < hi) {" });
    expect(c.lines.py).toEqual({ bad: 3, wrong: "while lo <= hi:", right: "while lo < hi:" });
    expect(dsaBugCard("bug-nope")).toBeNull();
    expect(dsaBugCard("spot-01")).toBeNull();
  });

  it("has one bug for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals), in lesson order", () => {
    // Lesson 1 teaches the method, 23 spots patterns, and 24 is a bug hunt already.
    expect(bugs.map((q) => q.id)).toEqual(dsaLessons.slice(1, 22).map((l) => `bug-${l.slug}`));
  });

  it("labels the input for the shown code alone: a run that takes only some of the lesson's inputs gets the bug's own label", () => {
    // A lesson preset's label names every input (coins and an amount beside bookings), and the card's code takes one.
    const lessonWide = bugs.filter((q) => getDsaLesson(q.lesson.replace(/^dsa-/, ""))!.runs[q.run]!.args && !q.input).map((q) => q.id);
    expect(lessonWide).toEqual([]);
  });

  it("drops BFS's visited check, as approved: with no way to the bottom-right, the start island re-queues itself forever", () => {
    const c = dsaBugCard("bug-bfs-dfs")!;
    expect([c.lines.ts.wrong, c.lines.py.wrong]).toEqual(['if (grid[ny]?.[nx] === "1") {', "if land(ny, nx):"]);
    expect(trace(c.algo, structuredClone(c.input)).stopped).toBe("limit");
  });

  it("says nothing in the hashing why that its own example contradicts", () => {
    const q = bugs.find((x) => x.id === "bug-hashing")!;
    const { nums, target } = dsaBugCard("bug-hashing")!.input as { nums: number[]; target: number };
    // Some stored needs (target − x) are numbers in the list, so the why can't say they never were.
    expect(nums.some((x) => nums.includes(target - x))).toBe(true);
    expect(q.why).not.toMatch(/never in the list/);
  });

  it("shows the failing input's values in its label, not a description of them", () => {
    // Every number, word or grid row the shown code takes must be in the label ("15 nodes · 13" names none of them).
    const parts = (v: unknown): string[] =>
      v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v.flatMap(parts) : typeof v === "object" ? parts((v as { edges?: unknown }).edges ?? []) : [String(v)];
    const hidden = bugs.flatMap((q) => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      const c = dsaBugCard(q.id)!;
      const fields = lesson.runs[q.run]!.args ?? Object.keys(lesson.input);
      const missing = fields.flatMap((f) => parts(c.input[f])).filter((p) => !new RegExp(`(^|[^0-9a-z.#])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^0-9a-z.#])`).test(c.label));
      return missing.length ? [`${q.id}: ${c.label} (missing ${missing.slice(0, 3).join(", ")})`] : [];
    });
    expect(hidden).toEqual([]);
  });

  it("never says 1 ways, and starts two pointers' run on a picture marking the cell where it goes wrong", () => {
    for (const q of bugs) for (const f of trace(dsaBugCard(q.id)!.algo, structuredClone(dsaBugCard(q.id)!.input)).frames) expect(f.note, q.id).not.toMatch(/\b1 ways\b/);
    const c = dsaBugCard("bug-two-pointers")!;
    const frames = trace(c.algo, structuredClone(c.input)).frames;
    const bad = frames.find((f) => f.site === "bad")!;
    const nums = bad.structs.nums as { marks: (string | null)[] };
    expect(nums.marks).toEqual([null, null, "bad", null]);
  });

  it("gives every bug a buggy algorithm, and every buggy algorithm a bug", () => {
    expect(Object.keys(bugAlgos).sort()).toEqual(bugs.map((q) => q.id).sort());
  });

  for (const q of bugs) {
    it(`${q.id}: changes one line of its step's code in each language, marked bad`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      expect(lesson, "lesson").toBeTruthy();
      const run = lesson.runs[q.run]!;
      expect(run, "run").toBeTruthy();
      expect(lesson.steps.find((s) => s.id === q.step)?.run, "the step shows the bug's run").toBe(q.run);
      expect(q.id).toBe(`bug-${lesson.slug}`);
      const c = dsaBugCard(q.id)!;
      for (const lang of ["ts", "py"] as const) {
        const before = parseListing(dsaCode[lesson.slug]!.listings[run.listing]![lang], lang);
        const after = parseListing(c.listings[lang], lang);
        expect(after.lines.length, lang).toBe(before.lines.length);
        const differ = before.lines.flatMap((l, i) => (l !== after.lines[i] ? [i + 1] : []));
        expect(differ, `${lang}: exactly one line differs`).toEqual([c.lines[lang].bad]);
        expect(after.sites.bad, `${lang}: only the changed line is marked bad`).toEqual([c.lines[lang].bad]);
        expect(c.lines[lang].wrong.trim()).not.toBe(c.lines[lang].right.trim());
      }
      // The prompt says what the code should do; quoting the changed code would point at the line. The why comes after,
      // but quoting a whole line there reads as a copy of the fix rather than a reason.
      for (const lang of ["ts", "py"] as const) for (const text of [c.lines[lang].wrong, c.lines[lang].right]) {
        expect(q.prompt).not.toContain(text.trim());
        expect(q.why).not.toContain(text.trim());
      }
    });

    it(`${q.id}: fails on its input: reaches the bad line, then returns a wrong answer or never finishes`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      const c = dsaBugCard(q.id)!;
      expect(Boolean(q.preset) !== Boolean(q.input), "a preset or its own input, not both").toBe(true);
      expect(checkValue(lesson.input, c.input), "the input is valid for the lesson").toEqual([]);
      const correct = trace(dsaCode[lesson.slug]!.algos[lesson.runs[q.run]!.algo]!, structuredClone(c.input));
      expect(correct.stopped, "the correct run finishes").toBeUndefined();
      const buggy = trace(c.algo, structuredClone(c.input));
      const firstBad = buggy.frames.findIndex((f) => f.site === "bad");
      expect(firstBad, "the buggy run reaches the bad line").toBeGreaterThanOrEqual(0);
      if (!buggy.stopped) expect(show(buggy.result), "the buggy run returns a wrong answer").not.toBe(show(correct.result));
      // Every line the buggy run lights is in both changed listings.
      for (const lang of ["ts", "py"] as const) {
        const marked = new Set(Object.keys(parseListing(c.listings[lang], lang).sites));
        for (const f of buggy.frames) expect(marked.has(f.site), `${lang} marks site ${f.site}`).toBe(true);
      }
    });

    it(`${q.id}: its changed listings return what its buggy run returns`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      const c = dsaBugCard(q.id)!;
      const buggy = trace(c.algo, structuredClone(c.input));
      // A run that stops at the frame limit has a listing that would never return, so only its trace is checked.
      if (buggy.stopped) return;
      const args = argsFor(lesson.input, c.input, lesson.runs[q.run]!.args);
      expect(show(runTsListing(parseListing(c.listings.ts, "ts").code, structuredClone(args))), "TypeScript").toBe(show(buggy.result));
      if (python) expect(show(runPyListing(parseListing(c.listings.py, "py").code, structuredClone(args))), "Python").toBe(show(buggy.result));
    });
  }
});
