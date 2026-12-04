import type { DsaLesson, Frame } from "@tintelix/schema";

/** The answers worked out plainly: a sorted sweep for the merges (both merge runs agree), and biggest-coin-first. */
function answers(bookings: number[][], coins: number[], amount: number) {
  const blocks: number[][] = [];
  for (const [a, b] of [...bookings].sort((x, y) => x[0]! - y[0]!))
    if (blocks.length && a! <= blocks.at(-1)![1]!) blocks.at(-1)![1] = Math.max(blocks.at(-1)![1]!, b!);
    else blocks.push([a!, b!]);
  let left = amount;
  let count = 0;
  for (const c of [...coins].sort((x, y) => y - x))
    while (c <= left) {
      left -= c;
      count++;
    }
  return { slow: blocks, pattern: blocks, greedy: left === 0 ? count : -1 };
}
const preset = (id: string, label: string, bookings: number[][], coins: number[], amount: number, edge?: "empty" | "one" | "none" | "worst") => ({
  id,
  label,
  input: { bookings, coins, amount },
  expect: null,
  expectByRun: answers(bookings, coins, amount),
  ...(edge ? { edge } : {}),
});
const chain = [[1, 2], [4, 5], [7, 8], [10, 11], [13, 15], [14, 17], [16, 18], [17, 20]];
type Spans = Extract<Frame["structs"][string], { kind: "intervals" }>;

/** Lesson 22: biggest coin first fails for 1, 3 and 4; sorted intervals merge. */
export const greedyIntervals: DsaLesson = {
  id: "dsa-greedy-intervals",
  home: "dsa",
  slug: "greedy-intervals",
  topic: "Greedy and intervals",
  title: "When the obvious choice is right",
  promise: "Biggest coin first fails for 1, 3 and 4; sorted intervals merge.",
  minutes: 13,
  level: 3,
  runs: {
    slow: { algo: "everyPair", label: "Compare every pair", listing: "pairs", time: "O(n³)", space: "O(n)", args: ["bookings"] },
    greedy: { algo: "biggestFirst", label: "Biggest coin first", listing: "greedy", time: "O(coins + answer)", space: "O(1)", args: ["coins", "amount"] },
    pattern: { algo: "sortSweep", label: "Sort, then sweep", listing: "sweep", time: "O(n log n)", space: "O(n)", args: ["bookings"] },
  },
  presets: [
    preset("example", "5 bookings · 11 from 1, 2, 5", [[2, 6], [1, 3], [8, 10], [9, 9], [15, 18]], [1, 2, 5], 11),
    preset("chain", "4 apart, then 4 that chain · 6 from 1, 2", chain, [1, 2], 6, "worst"),
    preset("tricky", "Two that touch · 6 from 1, 3, 4", [[1, 4], [4, 5]], [1, 3, 4], 6),
    preset("apart", "None overlap · 3 from 2", [[1, 2], [4, 5], [7, 8]], [2], 3, "none"),
    preset("one", "One booking · 7 from 7", [[3, 5]], [7], 7, "one"),
    preset("empty", "No bookings · 0 from 1", [], [1], 0, "empty"),
  ],
  input: {
    bookings: { kind: "intervals", label: "Bookings: 1-3 runs from 1 to 3", count: [0, 8], min: 0, max: 20 },
    coins: { kind: "ints", label: "Coins", min: 1, max: 20, length: [1, 5], distinct: true },
    amount: { kind: "int", label: "Amount", min: 0, max: 40 },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "When the obvious choice is right",
      short: "Bookings",
      text: [
        "A room has these bookings, each from a start time to an end time. Merge the ones that overlap or touch, so you can see when the room is actually busy.",
        "A **greedy** method makes the obvious choice at each step and never goes back on it. Sometimes that's exactly right, and sometimes it isn't. This lesson has one of each.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "slow",
      part: "slow",
      title: "Compare every pair",
      short: "Pairs",
      text: ["Check every pair of bookings. When two overlap, merge them, and start checking from the beginning again, because the bigger booking may now overlap others. {slowSteps} comparisons for 5 bookings: up to n² per merge, and up to n merges."],
      run: "slow",
      preset: "example",
    },
    {
      id: "pattern",
      part: "pattern",
      title: "Sort, then sweep once",
      short: "Sweep",
      text: [
        "Sort the bookings by start time first. Then walk along them once: if a booking starts before the current block ends, stretch the block to cover it; otherwise it starts a new block.",
        "After sorting, nothing later can reach back into a block you've closed, so the obvious choice is always right. {patternSteps} steps: O(n log n) for the sort, then one pass.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "new", nth: 2 },
        ask: "Next is 9–9, which starts inside the block 8–10. What happens to the block?",
        options: ["It stays 8–10: the later end wins", "It shrinks to 8–9", "9–9 starts a new block"],
        answer: 0,
        check: (f) => {
          const out = (f.structs.merged as Spans).bars;
          return out.length === 3 ? 2 : out.at(-1)?.to === 10 ? 0 : 1;
        },
      },
    },
    {
      id: "greedy",
      part: "pattern",
      title: "Biggest coin first",
      short: "Coins",
      text: [
        "Lesson 20 filled a whole row to find the fewest coins. Greedy is quicker: take the biggest coin that still fits, again and again. For 11 from coins 1, 2 and 5 that's 5 + 5 + 1: 3 coins, which is the best there is.",
        "It takes {greedySteps} steps here, with no table at all.",
      ],
      run: "greedy",
      preset: "example",
    },
    {
      id: "compare",
      part: "pattern",
      title: "One sort beats comparing every pair",
      short: "Compare",
      text: ["8 bookings: 4 that never overlap, then 4 that chain together. Every merge sends the slow way back to the start, past the 4 that never merge: {slowSteps} comparisons. Sorting then sweeping takes {patternSteps} steps."],
      run: "pattern",
      preset: "chain",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "When the obvious choice is wrong",
      short: "Breaks",
      text: [
        "Make 6 from coins 1, 3 and 4. Biggest first takes 4, then 1, then 1: 3 coins. But 3 + 3 makes 6 with 2. Taking the 4 looked best and ruled out the better answer, and greedy never goes back.",
        "Greedy works only when you can show the obvious choice is never a mistake, as sorting showed for the bookings. If you can't, use the DP row from lesson 20.",
      ],
      run: "greedy",
      preset: "tricky",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for greedy",
      short: "Spot it",
      text: ["Reach for greedy, usually after a sort, when you can argue that the obvious choice is never a mistake: the earliest start, the earliest finish, the furthest reach. If a small counterexample beats it, it's a DP problem. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["Merge Intervals is this lesson's sweep, and Insert Interval sweeps with one new booking added. Non-overlapping Intervals sorts by end and keeps whatever finishes first. Jump Game keeps track of the furthest you can reach. In Gas Station, if the tank goes negative, start again from the next station."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Greedy makes the obvious choice and never goes back. It's right only when you can show that choice is never a mistake. For intervals, sort by start (or by end) and sweep once: O(n log n). When a small counterexample breaks it, go back to DP."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "Intervals, schedules, reaching as far as possible: a choice that looks obviously best at each step",
    reachFor: "Greedy, usually after a sort: sort by start to merge, by end to keep the most; sweep once",
    askYourself: "Can I show the obvious choice is never a mistake, or is there a small counterexample?",
    whyItWorks: "After sorting, nothing later can undo an earlier choice, so one pass is enough: O(n log n)",
    trap: "Greedy coins: 1, 3, 4 for 6 takes 4 + 1 + 1, but 3 + 3 is better. No proof means DP",
  },
  practice: [
    { slug: "jump-game", core: true },
    { slug: "gas-station", core: true },
    { slug: "merge-intervals", core: true },
    { slug: "insert-interval", core: true },
    { slug: "non-overlapping-intervals", core: true },
  ],
  ask: ["Do touching intervals (one ends where the next starts) count as overlapping?", "Are the intervals sorted already?", "Do you need the merged list, a count, or the fewest to remove?"],
  buildsOn: ["dsa-heaps", "dsa-dp-1d"],
  questions: [],
  cheatsheet: [
    { heading: "Merge intervals", text: ["Sort by start. Keep a list of blocks; if the next interval starts at or before the last block's end, set that end to the larger of the two, else push a new block."] },
    { heading: "Keep the most", text: ["To keep as many non-overlapping intervals as possible, sort by end and keep each one that starts after the last one kept ends."] },
    { heading: "Greedy or DP?", text: ["Greedy is right only with a reason the choice can't hurt. Biggest coin first works for 1, 2, 5 and fails for 1, 3, 4; then fill the DP row."] },
  ],
};
