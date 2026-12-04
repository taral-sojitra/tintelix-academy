import type { DsaLesson, Frame } from "@tintelix/schema";

/** Each run's answer worked out with plain code, as the earlier lessons do, so the presets don't trust the traced algorithms. */
function answers(nums: number[], target: number, s: string, k: number) {
  // The inward walk as its listing writes it: on unsorted numbers it can miss a pair, and that's what it returns.
  let slow: number[] | null = null;
  for (let lo = 0, hi = nums.length - 1; lo < hi && !slow; ) {
    const sum = nums[lo]! + nums[hi]!;
    if (sum === target) slow = [lo, hi];
    else if (sum < target) lo++;
    else hi--;
  }
  let pairs: number[] | null = null;
  for (let i = 0; i < nums.length && !pairs; i++) for (let j = i + 1; j < nums.length && !pairs; j++) if (nums[i]! + nums[j]! === target) pairs = [i, j];
  // One pass finds the earliest second number, paired with the latest earlier partner.
  let pattern: number[] | null = null;
  for (let j = 0; j < nums.length && !pattern; j++) for (let i = j - 1; i >= 0 && !pattern; i--) if (nums[i]! + nums[j]! === target) pattern = [i, j];
  let window = 0;
  for (let i = 0; i < s.length; i++) for (let j = i; j < s.length; j++) if (new Set(s.slice(i, j + 1)).size === j - i + 1) window = Math.max(window, j - i + 1);
  const topk = k <= nums.length ? [...nums].sort((a, b) => b - a)[k - 1]! : null;
  let search = -1;
  for (let lo = 0, hi = nums.length - 1; lo <= hi; ) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] === target) {
      search = mid;
      break;
    }
    if (nums[mid]! < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return { slow, pairs, pattern, window, topk, search };
}
const preset = (id: string, label: string, nums: number[], target: number, s: string, k: number, edge?: "one" | "dupes" | "none" | "worst") => ({
  id,
  label,
  input: { nums, target, s, k },
  expect: null,
  expectByRun: answers(nums, target, s, k),
  ...(edge ? { edge } : {}),
});
const has = (f: Frame, name: string) => f.pointers.some((p) => p.name === name);

/** Lesson 23: signals in a problem point to a pattern; check the guess on a tiny case. */
export const spottingPatterns: DsaLesson = {
  id: "dsa-spotting-patterns",
  home: "dsa",
  slug: "spotting-patterns",
  topic: "Spotting the pattern",
  title: "Which tool does this need?",
  promise: "Signals in a problem point to a pattern; check the guess on a tiny case.",
  minutes: 14,
  level: 3,
  runs: {
    slow: { algo: "inward", label: "Two pointers, guessed from a keyword", listing: "inward", time: "O(n)", space: "O(1)", args: ["nums", "target"] },
    pairs: { algo: "everyPair", label: "Every pair", listing: "every-pair", time: "O(n²)", space: "O(1)", args: ["nums", "target"] },
    window: { algo: "growShrink", label: "Sliding window", listing: "window", time: "O(n)", space: "O(1): 26 letters", args: ["s"] },
    topk: { algo: "topK", label: "A heap of size k", listing: "top-k", time: "O(n log k)", space: "O(k)", args: ["nums", "k"] },
    search: { algo: "binary", label: "Binary search", listing: "binary", time: "O(log n)", space: "O(1)", args: ["nums", "target"] },
    pattern: { algo: "seenMap", label: "Hashing: one pass with a map", listing: "one-pass", time: "O(n)", space: "O(n)", args: ["nums", "target"] },
  },
  presets: [
    preset("example", "1 4 2 3 · target 5 · abcabcbb · k 2", [1, 4, 2, 3], 5, "abcabcbb", 2),
    preset("sorted", "1 3 5 7 9 11 · target 7 · pwwkew · k 3", [1, 3, 5, 7, 9, 11], 7, "pwwkew", 3),
    preset("late", "10 numbers, the pair at the end · target 39", [8, 7, 6, 5, 4, 3, 2, 1, 19, 20], 39, "abcdefghij", 4, "worst"),
    preset("none", "No pair · no letters", [1, 2], 9, "", 1, "none"),
    preset("one", "One number · one letter", [5], 5, "a", 1, "one"),
    preset("same", "All the same", [2, 2, 2, 2], 4, "aaaa", 2, "dupes"),
  ],
  input: {
    nums: { kind: "ints", label: "Numbers", min: -50, max: 99, length: [0, 10] },
    target: { kind: "int", label: "Target", min: -100, max: 200 },
    s: { kind: "text", label: "Letters", alphabet: "a-z", length: [0, 12] },
    k: { kind: "int", label: "k", min: 1, max: 5 },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Which tool does this need?",
      short: "Guess",
      text: [
        "Every lesson so far named its pattern before it began. A problem in an interview doesn't. This lesson practises the step in between: read the problem for **signals**, guess a pattern, then check the guess on a tiny case you can work by hand, before writing the real code.",
        "A signal is something about the input or the question: sorted or not, an unbroken run, the k biggest, a sorted list to search. Words like \"pair\" or \"sum\" are only keywords.",
      ],
      run: "slow",
      preset: "example",
      to: "start",
    },
    {
      id: "slow",
      part: "slow",
      title: "A keyword isn't a signal",
      short: "Keyword",
      text: [
        "\"Find two numbers that add up to the target.\" The words pair and sum shout two pointers, the inward walk from lesson 5. Check that guess on a tiny case first: 1, 4, 2 and 3, target 5.",
        "The walk misses both pairs, 1 + 4 and 2 + 3. Two pointers needs sorted numbers, and these aren't. The signal that mattered was sorted, not pair.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "hash",
      part: "pattern",
      title: "A pair in an unsorted list",
      short: "Pair",
      text: [
        "Same question, same tiny case: two numbers that add up to 5, in a list that isn't sorted. Pick the tool, then watch the run check your guess.",
        "The signals: the list is unsorted, and each number needs one partner. {patternSteps} steps here, in one pass, and order doesn't matter.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: "start",
        ask: "Two numbers that add up to the target, in an unsorted list. Which tool?",
        options: ["Hashing", "Two pointers", "Binary search"],
        answer: 0,
        check: (f) => (f.structs.seen ? 0 : has(f, "mid") ? 2 : 1),
      },
    },
    {
      id: "window",
      part: "pattern",
      title: "The longest run with no repeats",
      short: "Run",
      text: [
        "\"The longest stretch of these letters with no letter twice.\" Pick the tool, then watch the run.",
        "The signals: an unbroken stretch, and you want the best one. {windowSteps} steps for abcabcbb, and no letter is visited twice from the left.",
      ],
      run: "window",
      preset: "example",
      predict: {
        at: "start",
        ask: "The longest unbroken stretch with no repeated letter. Which tool?",
        options: ["Sliding window", "Backtracking", "Two pointers"],
        answer: 0,
        check: (f) => (f.structs.window ? 0 : has(f, "lo") ? 2 : 1),
      },
    },
    {
      id: "topk",
      part: "pattern",
      title: "The k biggest",
      short: "Top k",
      text: [
        "\"The 2nd largest of these numbers.\" Pick the tool, then watch the run.",
        "The signals: the k biggest matter, and the rest don't need putting in order. {topkSteps} steps here, O(n log k).",
      ],
      run: "topk",
      preset: "example",
      predict: {
        at: "start",
        ask: "The kth largest number in a list. Which tool?",
        options: ["Heaps and priority queues", "Binary search trees", "Stacks and queues"],
        answer: 0,
        check: (f) => (f.structs.heap ? 0 : Object.values(f.structs).some((s) => s.kind === "tree") ? 1 : 2),
      },
    },
    {
      id: "search",
      part: "pattern",
      title: "Is it in a sorted list?",
      short: "Search",
      text: [
        "\"Where is 7 in this sorted list?\" Pick the tool, then watch the run.",
        "The signals: the list is sorted, and you want one position. {searchSteps} steps for 6 numbers, and about 20 for a million.",
      ],
      run: "search",
      preset: "sorted",
      predict: {
        at: "start",
        ask: "Find one value's position in a sorted list. Which tool?",
        options: ["Binary search", "Hashing", "Two pointers"],
        answer: 0,
        check: (f) => (has(f, "mid") ? 0 : f.structs.seen ? 1 : 2),
      },
    },
    {
      id: "breaks",
      part: "breaks",
      title: "A tiny case can't catch slow",
      short: "Breaks",
      text: [
        "Every pair passes every tiny case. It's right, just slow, so a hand check can't rule it out. Check the guess against n as well: with 100,000 numbers, every pair is 5 billion checks and one pass is 100,000.",
        "Here, with the pair at the end of 10 numbers: {pairsSteps} checks against {patternSteps} steps. The pattern cheatsheet's input-size table says which speeds fit which n.",
      ],
      run: "pattern",
      preset: "late",
      compare: ["pairs", "pattern"],
    },
    {
      id: "spot",
      part: "spot",
      title: "A routine for any problem",
      short: "Routine",
      text: [
        "1. List the signals: sorted? an unbroken run? the k biggest? a graph hiding in the moves? 2. Guess the pattern they point to. 3. Work a tiny case by hand, including an edge: empty, one item, duplicates. 4. Check the speed against n.",
        "If the guess fails the tiny case, the failure usually names the missing signal, like sorted here. The Which pattern? page asks these questions one at a time.",
      ],
      run: "slow",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Signals are facts about the input and the question, not keywords. Guess from them, check the guess on a tiny case, then check its speed against n. A failed tiny case points to the signal you missed."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  practice: [],
  ask: ["Is the input sorted, or can I sort it?", "Is the answer an unbroken run, a few items, or one position?", "How big can n get?"],
  buildsOn: ["arrays-big-o", "strings", "hashing", "two-pointers", "sliding-window", "binary-search", "recursion", "backtracking", "linked-lists", "stacks-queues", "binary-trees", "binary-search-trees", "heaps", "tries", "bfs-dfs", "topological-sort", "dijkstra", "union-find", "dp-1d", "dp-tables", "greedy-intervals"].map((s) => `dsa-${s}`),
  questions: [],
  cheatsheet: [
    { heading: "Signals, not keywords", text: ["Sorted → two pointers or binary search. Unsorted pair → hashing. Best unbroken run → sliding window. The k biggest → a heap. Moves between states → a graph."] },
    { heading: "Check the guess", text: ["Work a tiny case by hand, with an edge: empty, one item, duplicates. A wrong answer usually names the missing signal."] },
    { heading: "Check the speed", text: ["n up to 5,000 allows n²; up to a million needs n log n or n. The pattern cheatsheet has the full table."] },
  ],
};
