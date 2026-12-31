import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEETCODE as allLeetCode, learnCards as allLearnCards, leetcodeUrl as allLeetcodeUrl, subjects, WHICH_PATTERN as allWhich, WHICH_PATTERN_START as allStart } from "./index";
import { LEETCODE, learnCards, leetcodeUrl, SUBJECT_TITLES, WHICH_PATTERN, WHICH_PATTERN_START } from "./light";

describe("the light entry", () => {
  it("names every subject with its title", () => {
    expect(SUBJECT_TITLES).toEqual(Object.fromEntries(subjects.map((s) => [s.id, s.title])));
  });

  it("re-exports the same objects as the course index", () => {
    expect(learnCards).toBe(allLearnCards);
    expect(LEETCODE).toBe(allLeetCode);
    expect(leetcodeUrl).toBe(allLeetcodeUrl);
    expect(WHICH_PATTERN).toBe(allWhich);
    expect(WHICH_PATTERN_START).toBe(allStart);
  });

  it("imports no lesson", () => {
    const here = import.meta.dirname;
    const specs = (src: string) => [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]!);
    const own = specs(readFileSync(join(here, "light.ts"), "utf8"));
    expect(own.filter((s) => s.startsWith(".")).sort()).toEqual(["./dsa/leetcode", "./dsa/which-pattern", "./practice/learn"]);
    expect(own.filter((s) => !s.startsWith(".") && !s.startsWith("@tintelix/schema"))).toEqual([]);
    for (const rel of own.filter((s) => s.startsWith("."))) {
      const src = readFileSync(join(here, `${rel}.ts`), "utf8");
      for (const bad of ['from "./index"', 'from "../index"', '/lesson"', 'from "@tintelix/content"']) expect(src, `${rel} must not import ${bad}`).not.toContain(bad);
      expect(specs(src).filter((s) => !s.startsWith("@tintelix/schema")), `${rel} imports only types`).toEqual([]);
    }
  });
});
