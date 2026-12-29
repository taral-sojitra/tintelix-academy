import type { DsaLesson } from "@tintelix/schema";

/** Each run's answer worked out with plain code (sorting, and a plain sift-up build), so the presets don't trust the traced algorithms. */
function answers(nums: number[], k: number) {
  const heap: number[] = [];
  for (const x of nums) {
    heap.push(x);
    for (let i = heap.length - 1; i > 0 && heap[i]! < heap[(i - 1) >> 1]!; i = (i - 1) >> 1) [heap[i], heap[(i - 1) >> 1]] = [heap[(i - 1) >> 1]!, heap[i]!];
  }
  const desc = [...nums].sort((a, b) => b - a);
  const kth = k <= nums.length ? desc[k - 1]! : null;
  return { push: heap, pop: [...nums].sort((a, b) => a - b), slow: kth, pattern: kth };
}
const preset = (id: string, label: string, nums: number[], k: number, edge?: "empty" | "one" | "dupes" | "worst") => ({
  id,
  label,
  input: { nums, k },
  expect: null,
  expectByRun: answers(nums, k),
  ...(edge ? { edge } : {}),
});

/** Lesson 14: push bubbles up, pop sinks down; the k largest with a small heap. */
export const heaps: DsaLesson = {
  id: "dsa-heaps",
  home: "dsa",
  slug: "heaps",
  topic: "Heaps and priority queues",
  title: "Always serve the smallest first",
  promise: "Push bubbles up, pop sinks down; top k, merging lists, a running median.",
  minutes: 14,
  level: 2,
  runs: {
    push: { algo: "heapPush", label: "Push", listing: "push", time: "O(log n) each", space: "O(n)", args: ["nums"] },
    pop: { algo: "heapPop", label: "Pop", listing: "pop", time: "O(log n) each", space: "O(n)", args: ["nums"] },
    slow: { algo: "scanMax", label: "Scan for the biggest, k times", listing: "scan", time: "O(n · k)", space: "O(n)" },
    pattern: { algo: "topK", label: "A heap of size k", listing: "top-k", time: "O(n log k)", space: "O(k)" },
  },
  presets: [
    preset("example", "5, 3, 8, 1, 9, 2, 7 · k 3", [5, 3, 8, 1, 9, 2, 7], 3),
    preset("dupes", "4, 4, 1, 4, 2 · k 2", [4, 4, 1, 4, 2], 2, "dupes"),
    preset("negatives", "−3, 0, −7, 2, −1 · k 2", [-3, 0, -7, 2, -1], 2),
    preset("worst", "10 down to 1 · k 4", [10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 4, "worst"),
    preset("one", "One number · k 1", [7], 1, "one"),
    preset("empty", "No numbers · k 1", [], 1, "empty"),
  ],
  input: {
    nums: { kind: "ints", label: "Numbers", min: -99, max: 99, length: [0, 10] },
    k: { kind: "int", label: "k", min: 1, max: 8 },
  },
  counter: "Comparisons",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "The smallest, every time",
      short: "Priority",
      text: [
        "Jobs arrive in any order, and the most urgent (the smallest number) must always come out next. Sorting again after every new job is far too slow.",
        "A **heap** keeps just enough order to hand back the smallest at once.",
      ],
      run: "push",
      preset: "example",
      to: "start",
    },
    {
      id: "push",
      part: "pattern",
      title: "Push: add at the end, bubble up",
      short: "Push",
      text: [
        "A heap is a tree packed into an array: the children of position i sit at 2i + 1 and 2i + 2. Every parent is no bigger than its children, so the smallest is at the top.",
        "To push, add the value at the end, then swap it with its parent while it's smaller. The tree is only log n tall: {pushSteps} comparisons for 7 pushes.",
      ],
      run: "push",
      preset: "example",
      predict: {
        at: { site: "push", nth: 2 },
        ask: "3 is added at the end, as 5's child. What happens next?",
        options: ["It swaps up past 5", "It stays where it is", "It moves to the far end"],
        answer: 0,
        check: (f) => (f.site === "up" ? 0 : f.site === "push" ? 1 : 2),
      },
    },
    {
      id: "pop",
      part: "pattern",
      title: "Pop: take the top, sink the last",
      short: "Pop",
      text: [
        "To pop, take the top. Move the last value into the gap, then swap it down past its smaller child until neither child is smaller.",
        "Each pop is O(log n), and the pops come out smallest first: {popSteps} comparisons to empty the heap.",
      ],
      run: "pop",
      preset: "example",
    },
    {
      id: "kth",
      part: "problem",
      title: "The 3rd largest",
      short: "Top k",
      text: ["Which number is the 3rd largest of 5, 3, 8, 1, 9, 2, 7? It's 7. How little work can find it?"],
      run: "slow",
      preset: "example",
      to: "start",
    },
    {
      id: "scan",
      part: "slow",
      title: "Scan for the biggest, k times",
      short: "Scan k times",
      text: ["Scan for the biggest, set it aside, and repeat 3 times: {slowSteps} comparisons. That's about n × k: fine for k = 3, slow when k grows."],
      run: "slow",
      preset: "example",
    },
    {
      id: "top-k",
      part: "pattern",
      title: "A heap of the k biggest",
      short: "Heap of k",
      text: [
        "Keep the k biggest numbers seen so far in a heap with the smallest of them on top. A new number that beats the top replaces it and sinks; anything else is skipped after one comparison.",
        "At the end the top is the kth largest: {patternSteps} comparisons, O(n log k).",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "skip", nth: 1 },
        ask: "The heap holds 3, 5 and 8, with 3 on top. 9 arrives. What happens?",
        options: ["9 replaces 3 and sinks", "9 is skipped", "9 joins: now 4 numbers"],
        answer: 0,
        check: (f) => (f.site === "replace" ? 0 : f.site === "skip" ? 1 : 2),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "k passes against one",
      short: "Compare",
      text: ["10 numbers, k = 4: scanning takes {slowSteps} comparisons, the heap {patternSteps}. Once the heap holds the 4 biggest, every smaller number costs one comparison."],
      run: "pattern",
      preset: "worst",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "A heap only knows its smallest",
      short: "Breaks",
      text: [
        "The heap's order is loose: below the top, values sit anywhere that keeps parents smaller. Finding any other value means looking at every cell, O(n), and reading them all in order means popping everything, O(n log n).",
        "For lookups, use a hash map; for a sorted view that changes, a balanced search tree.",
      ],
      run: "push",
      preset: "example",
      from: "end",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for a heap",
      short: "Spot it",
      text: ["Reach for a heap when you need the smallest or largest again and again while things keep arriving. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: [
        "Kth Largest Element is this lesson's heap of k. Merge k Sorted Lists keeps one head from each list in a heap. Find Median from Data Stream balances two heaps, one for each half. Top K Frequent Elements counts first, then keeps a heap of the k most frequent. Smallest Number in Infinite Set pops the smallest again and again.",
      ],
      run: "pop",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["A heap is a tree packed into an array, each parent no bigger than its children. Push bubbles up, pop sinks down: O(log n) each. For the k largest, keep a min-heap of size k: O(n log k)."],
      run: "pattern",
      preset: "worst",
      from: "end",
    },
  ],
  card: {
    signal: "The smallest or largest again and again: top k, the next job, merging sorted lists, a running median",
    reachFor: "A heap (priority queue): push and pop in O(log n), with the smallest always on top",
    askYourself: "Do I need everything in order, or just the best few, one at a time?",
    whyItWorks: "Every parent is no bigger than its children, so the top is the smallest and any swap path is log n long",
    trap: "For the k largest, keep a min-heap of size k, not all n; and a heap can't search for a value",
  },
  practice: [
    { slug: "kth-largest-element-in-an-array", core: true },
    { slug: "merge-k-sorted-lists", core: true },
    { slug: "find-median-from-data-stream", core: true },
    { slug: "top-k-frequent-elements", core: false },
    { slug: "smallest-number-in-infinite-set", core: false },
  ],
  ask: ["Smallest first or largest first?", "Is k small compared with n?", "Do new items keep arriving while I answer?"],
  buildsOn: ["dsa-linked-lists", "dsa-binary-trees"],
  questions: [],
  cheatsheet: [
    { heading: "Layout", text: ["An array: the children of i are 2i + 1 and 2i + 2, the parent of i is (i − 1) ÷ 2, rounded down. Every parent is no bigger than its children."] },
    { heading: "Push and pop", text: ["Push: add at the end, swap up while smaller than the parent. Pop: take the top, move the last value up, swap down past the smaller child. O(log n) each."] },
    { heading: "Top k", text: ["k largest: a min-heap of size k; replace the top when something bigger arrives. k smallest: a max-heap of size k (in Python, push negatives)."] },
  ],
};
