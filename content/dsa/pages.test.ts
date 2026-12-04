import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS } from "@tintelix/dsa/check";
import { dsaLessons } from "./index";
import { FIFTY, LISTS } from "./fifty";
import { LEETCODE } from "./leetcode";
import { DSA_PAGES } from "./pages";
import { BITS_CARD, INPUT_SIZES } from "./patterns";
import { WHICH_PATTERN, WHICH_PATTERN_START } from "./which-pattern";

const taught = dsaLessons.filter((l) => l.card);
const lesson = (slug: string) => dsaLessons.find((l) => l.slug === slug);

describe("the three DSA pages", () => {
  it("reserve exactly the slugs the lesson check keeps", () => {
    expect(DSA_PAGES.map((p) => p.slug)).toEqual(RESERVED_SLUGS);
  });

  it("list exactly 50 problems, each in 3 or more lists and in the registry", () => {
    expect(FIFTY).toHaveLength(50);
    expect(new Set(FIFTY.map((f) => f.slug)).size).toBe(50);
    for (const f of FIFTY) {
      expect(f.lists.length, f.slug).toBeGreaterThanOrEqual(3);
      expect(f.lists, f.slug).toEqual(LISTS.filter((l) => f.lists.includes(l)));
      expect(LEETCODE.some((p) => p.slug === f.slug), f.slug).toBe(true);
      expect(Boolean(f.lesson) !== Boolean(f.card), f.slug).toBe(true);
    }
  });

  it("star exactly the Tintelix 50 in the lessons' practice, each in the lesson it points to", () => {
    const starred = dsaLessons.flatMap((l) => l.practice.filter((p) => p.core).map((p) => `${l.slug}:${p.slug}`));
    const pointed = FIFTY.filter((f) => f.lesson).map((f) => `${f.lesson}:${f.slug}`);
    expect(starred.sort()).toEqual(pointed.sort());
    expect(pointed).toHaveLength(49);
    expect(FIFTY.filter((f) => f.card)).toEqual([{ slug: "counting-bits", lists: ["LeetCode 75", "Hello Interview", "GitHub Top 100"], card: "bits" }]);
  });

  it("asks questions that all lead somewhere real, with no loops, reaching every pattern lesson", () => {
    const byId = new Map(WHICH_PATTERN.map((q) => [q.id, q]));
    expect(byId.size).toBe(WHICH_PATTERN.length);
    const reached = new Set<string>();
    const lessons = new Set<string>();
    const walk = (id: string, path: string[]) => {
      expect(path, `loop at ${id}`).not.toContain(id);
      const q = byId.get(id);
      expect(q, `no question ${id}`).toBeDefined();
      reached.add(id);
      for (const a of [q!.yes, q!.no]) {
        if (typeof a === "string") walk(a, [...path, id]);
        else {
          const l = lesson(a.lesson);
          expect(l, `${id} → ${a.lesson}`).toBeDefined();
          expect(l!.steps.some((s) => s.id === a.step), `${id} → ${a.lesson}#${a.step}`).toBe(true);
          lessons.add(a.lesson);
        }
      }
    };
    walk(WHICH_PATTERN_START, []);
    expect([...reached].sort()).toEqual([...byId.keys()].sort());
    expect([...lessons].sort()).toEqual(taught.map((l) => l.slug).sort());
  });

  it("put every lesson's card, the input-size table and the bits card on the patterns page", () => {
    // Lessons 2–22 carry a card; lesson 1 (the method), 23 (spotting) and 24 (one hard problem) don't.
    expect(taught).toHaveLength(dsaLessons.filter((l) => !["how-to-solve", "spotting-patterns", "word-ladder"].includes(l.slug)).length);
    expect(INPUT_SIZES.map((r) => r.speed)).toEqual(["n!", "2ⁿ", "n³", "n²", "n log n or n", "log n or 1"]);
    for (const v of Object.values(BITS_CARD)) expect(v.length).toBeLessThan(140);
  });
});
