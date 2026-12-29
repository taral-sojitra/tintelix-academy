import { dsaLessons } from "./index";

/** Slips in DSA lessons that the Practice content check found, each pinned so it stays fixed. */
const lesson = (slug: string) => dsaLessons.find((l) => l.slug === slug)!;
const step = (slug: string, id: string) => lesson(slug).steps.find((s) => s.id === id)!.text.join(" ");
const sheet = (slug: string, heading: string) => lesson(slug).cheatsheet?.find((c) => c.heading === heading)?.text.join(" ") ?? "";

describe("DSA lesson slips the Practice content check found", () => {
  it("credits arrays-big-o's cheatsheet count to prefix sums, the lesson's pattern, not to sliding a window", () => {
    expect(sheet("arrays-big-o", "Sliding a window")).toBe("");
    expect(sheet("arrays-big-o", "Prefix sums")).toContain("Build prefix once, starting with a 0, then each window is one subtraction: {patternSteps} steps.");
  });

  it("says 5 queens skip attacked squares at once, since that run never meets a dead end", () => {
    expect(step("backtracking", "compare")).toContain("because an attacked square is skipped at once and nothing is ever built on it");
  });

  it("counts rocket's copy as copying 6 letters before the one comparison that fails", () => {
    expect(step("strings", "early")).toContain("Copying first takes {reverseSteps} steps: it copies all 6 letters before the one comparison that fails.");
  });

  it("gives binary search's off-by-one trap for a range that keeps hi inside it", () => {
    expect(lesson("binary-search").card?.trap).toBe("Off by one: keep hi inside the range, loop while lo ≤ hi, and move lo to mid + 1 and hi to mid − 1");
  });

  it("says how few levels can overflow the stack, Python's 1,000 included", () => {
    expect(sheet("recursion", "The call stack")).toContain("a few thousand levels can overflow the stack (Python stops at 1,000 by default)");
  });

  it("doesn't say every two-pointer check moves a pointer: the last one finds the pair", () => {
    expect(step("two-pointers", "inward")).toContain("each one finds the pair or moves a pointer");
  });

  it("says the last b stays in the window: each b leaves at most once", () => {
    expect(step("sliding-window", "busy")).toContain("every b enters once and leaves at most once");
  });

  it("explains union-find's 99 relabelling checks: each cable is read, then all 10 computers checked", () => {
    expect(step("union-find", "compare")).toContain("For each of the 9 cables, relabelling reads the cable and then checks all 10 computers");
    // The chain forms because 0 is each cable's first end: cables written the other way make a flat star.
    expect(step("union-find", "breaks")).toContain("With the cables written 0-1, 0-2 and so on");
  });

  it("says courses left over sit on a cycle or wait on one", () => {
    expect(sheet("topological-sort", "Cycles")).toContain("the rest sit on a cycle or wait on one");
  });

  it("doesn't claim breadth first search counts the robot's routes", () => {
    expect(step("dp-tables", "breaks")).toContain("Moves that can loop need a graph search instead: BFS from lesson 16 says whether the robot can get through, and in how few moves.");
  });

  it("rounds a heap parent's position down", () => {
    expect(sheet("heaps", "Layout")).toContain("the parent of i is (i − 1) ÷ 2, rounded down");
  });

  it("says a monotonic stack pops each item at most once: the warmest days are never popped", () => {
    expect(step("stacks-queues", "mono")).toContain("Each day is pushed once and popped at most once: {monoSteps} steps.");
    expect(step("stacks-queues", "recap")).toContain("so each is pushed once and popped at most once");
    expect(lesson("stacks-queues").card?.whyItWorks).toContain("each item is pushed once and popped at most once");
  });

  it("says each item leaves a sliding window at most once, in the recap, the card and the cheatsheet too", () => {
    expect(step("sliding-window", "recap")).toContain("Each item enters once and leaves at most once");
    expect(lesson("sliding-window").card?.whyItWorks).toContain("Each item enters once and leaves at most once");
    expect(sheet("sliding-window", "Grow and shrink")).toContain("each item enters once and leaves at most once");
  });
});
