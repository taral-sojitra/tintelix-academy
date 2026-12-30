import { describe, expect, it } from "vitest";
import { argsFor, checkValue, parseListing, trace } from "@tintelix/dsa";
import { hasPython, loopsOn, otherOrders, runPyListing, runTsListing, type OrderCase } from "@tintelix/dsa/check";
import { dsaCode, dsaGuidedCard, dsaLessons, getDsaLesson, guidedQuestions, LEETCODE } from "../index";

/**
 * Guided solve (spec §Build checks; LLD §12): seven checkpoints on a lesson's own problem. Written answers must be one of
 * their options; the edge and test answers come from the real run; and the code block must go in one order only, in
 * both languages.
 */
const python = hasPython();
const show = (v: unknown) => JSON.stringify(v ?? null);
const guided = guidedQuestions.flatMap((q) => (q.type === "guided" ? [q] : []));
const patternLessons = dsaLessons.slice(1, 22).map((l) => l.id);
const distinct = (xs: unknown[]) => new Set(xs.map(show)).size === xs.length;

describe("Guided solve", () => {
  it("has one guided solve for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals), in lesson order", () => {
    expect(guided.map((q) => q.id)).toEqual(dsaLessons.slice(1, 22).map((l) => `guided-${l.slug}`));
  });

  it("flags each LeetCode problem that is only related, and never marks the linked problem's reading wrong", () => {
    expect(guided.filter((q) => q.related).map((q) => q.id)).toEqual(["guided-arrays-big-o", "guided-binary-search", "guided-recursion", "guided-backtracking", "guided-tries", "guided-bfs-dfs", "guided-dijkstra", "guided-union-find", "guided-dp-tables"]);
    // Search Insert Position asks where the target would go; N-Queens II counts every placement.
    const restate = (id: string) => guided.find((q) => q.id === id)!.restate.options.join(" ");
    expect(restate("guided-binary-search")).not.toMatch(/would go/);
    expect(restate("guided-backtracking")).not.toMatch(/Count every/);
  });

  it("names the brute force each one times: a lesson run, or the approach in words", () => {
    expect(guided.filter((q) => !q.brute.run && !q.brute.approach).map((q) => q.id)).toEqual([]);
    expect(dsaGuidedCard("guided-strings")!.brute.approach).toBe("Cross out each letter of the first word in the second");
    expect(dsaGuidedCard("guided-two-pointers")!.brute.approach).toBe("Every pair");
  });

  it("makes Clarify's wrong questions plausible ones, not about printing, typing or display, so it can't be answered by elimination", () => {
    const giveaway = /\b(print|printed|typed|screen|shown|drawn|file|named|coloured|map)\b/i;
    expect(guided.flatMap((q) => q.clarify.options.filter((o) => giveaway.test(o)).map((o) => `${q.id}: ${o}`))).toEqual([]);
  });

  it("keeps its right restatements exact, its edge options about values, and its test answers out of their labels", () => {
    const q = (id: string) => guided.find((x) => x.id === id)!;
    // [3, 3] with target 6 is a fine answer: the numbers can be equal, the positions can't.
    expect(q("guided-hashing").restate.options[q("guided-hashing").restate.answer]).not.toMatch(/different numbers/);
    // "Nothing" isn't the empty list's job to say, so the empty list can't be the wrong option for it.
    expect(q("guided-backtracking").edge.wrong).not.toContainEqual([]);
    for (const g of guided) {
      const right = JSON.stringify(dsaGuidedCard(g.id)!.test.options[0]).replace(/^\[|\]$/g, "").replace(/,/g, ", ");
      if (right.length > 4) expect(g.test.label, g.id).not.toContain(right);
    }
  });

  it("resolves the two pointers guided solve, with answers from the real run", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    expect(c).toMatchObject({ lessonId: "dsa-two-pointers", slug: "two-pointers", stepId: "practice", run: "pattern", problem: { slug: "two-sum-ii-input-array-is-sorted", title: "Two Sum II - Input Array Is Sorted" } });
    expect(c.pattern.options[0]).toBe("Two pointers");
    expect(c.edge.options[0]).toBeNull();
    expect(c.test.options[0]).toEqual([2, 3]);
    expect(c.code.ts.lines.slice(c.code.ts.from - 1, c.code.ts.to)).toEqual(["    if (sum < target) {", "      lo++;", "    } else {", "      hi--;", "    }"]);
    expect(dsaGuidedCard("guided-nope")).toBeNull();
    expect(dsaGuidedCard("bug-two-pointers")).toBeNull();
  });

  for (const q of guided) {
    it(`${q.id}: sits on its lesson's practice step, on its own problem`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      expect(q.id).toBe(`guided-${lesson.slug}`);
      expect([q.step, q.level]).toEqual(["practice", 3]);
      expect(lesson.steps.some((s) => s.id === "practice")).toBe(true);
      expect(lesson.runs[q.run], "run").toBeTruthy();
      expect(lesson.practice.map((p) => p.slug), "the lesson lists its problem").toContain(q.leetcode);
      expect(LEETCODE.map((p) => p.slug), "the registry has it").toContain(q.leetcode);
    });

    it(`${q.id}: every written answer is one of its options`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      for (const part of [q.restate, q.brute]) {
        expect(part.answer).toBeLessThan(part.options.length);
        expect(distinct(part.options)).toBe(true);
      }
      expect(distinct(q.clarify.options)).toBe(true);
      expect(new Set(q.clarify.answer).size).toBe(2);
      for (const a of q.clarify.answer) expect(a).toBeLessThan(q.clarify.options.length);
      // The brute force's time is the named run's: the lesson's slow run, where that's this problem's brute force.
      if (q.brute.run) expect(q.brute.options[q.brute.answer], `${q.brute.run}'s time`).toBe(lesson.runs[q.brute.run]!.time);
      // A lesson whose slow run is the slow way to its pattern run's problem names it.
      if (lesson.runs.slow && q.run === "pattern") expect(q.brute.run, "the slow run named").toBe("slow");
      expect(new Set(q.pattern.misses).size).toBe(3);
      for (const m of q.pattern.misses) expect(patternLessons.filter((id) => id !== q.lesson), m).toContain(m);
    });

    it(`${q.id}: its edge case and its test take their answers from the real run`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      const algo = dsaCode[lesson.slug]!.algos[lesson.runs[q.run]!.algo]!;
      const preset = lesson.presets.find((p) => p.id === q.edge.preset)!;
      expect(preset?.edge, "an edge preset").toBeTruthy();
      const c = dsaGuidedCard(q.id)!;
      const edge = trace(algo, structuredClone(preset.input));
      expect(edge.stopped).toBeUndefined();
      expect(show(c.edge.options[0])).toBe(show(edge.result));
      expect(distinct(c.edge.options), "the edge's wrong options differ from its answer and each other").toBe(true);
      expect(checkValue(lesson.input, q.test.input), "the test input is valid").toEqual([]);
      const test = trace(algo, structuredClone(q.test.input));
      expect(test.stopped).toBeUndefined();
      expect(show(c.test.options[0])).toBe(show(test.result));
      expect(distinct(c.test.options), "the test's wrong options differ from its answer and each other").toBe(true);
    });

    it(`${q.id}: its code lines go in one order only, in both languages`, () => {
      const lesson = getDsaLesson(q.lesson.replace(/^dsa-/, ""))!;
      const run = lesson.runs[q.run]!;
      const algo = dsaCode[lesson.slug]!.algos[run.algo]!;
      // The lesson's presets, the test, and any inputs kept for this check; each answer is what the code as written returns.
      const inputs = [...lesson.presets.filter((p) => !loopsOn(run, p.id)).map((p) => p.input), ...(q.code.cases ?? []), q.test.input];
      const tsCode = parseListing(dsaCode[lesson.slug]!.listings[run.listing]!.ts, "ts").code;
      const cases: OrderCase[] = inputs.map((input) => {
        const args = argsFor(lesson.input, input, run.args);
        return { args, want: runTsListing(tsCode, structuredClone(args)) ?? null };
      });
      expect(show(cases.at(-1)!.want), "the code's test answer is the run's").toBe(show(trace(algo, structuredClone(q.test.input)).result));
      for (const lang of python ? (["ts", "py"] as const) : (["ts"] as const)) {
        const [from, to] = q.code[lang];
        const code = parseListing(dsaCode[lesson.slug]!.listings[run.listing]![lang], lang).code;
        const block = code.split("\n").slice(from - 1, to).map((l) => l.trim());
        expect(block.length, `${lang}: 4 to 6 lines`).toBeGreaterThanOrEqual(4);
        expect(block.length, `${lang}: 4 to 6 lines`).toBeLessThanOrEqual(6);
        expect(block.every(Boolean) && new Set(block).size === block.length, `${lang}: distinct, non-blank lines`).toBe(true);
        // The order as written returns the test's answer, and no other order returns every answer.
        const testArgs = argsFor(lesson.input, q.test.input, run.args);
        expect(show(lang === "ts" ? runTsListing(code, structuredClone(testArgs)) : runPyListing(code, testArgs)), `${lang}: as written`).toBe(show(cases.at(-1)!.want));
        // No other order works, but those listed as just as good: independent lines whose order doesn't matter.
        const sorted = (os: number[][]) => os.map((o) => o.join(",")).sort();
        expect(sorted(otherOrders(code, lang, from, to, cases)), `${lang}: other orders that work`).toEqual(sorted(q.code.also?.[lang] ?? []));
      }
      // Up to 719 orders per language, each time-limited: an order that loops forever costs the whole limit.
    }, 120_000);
  }
});
