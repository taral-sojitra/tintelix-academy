import type { DsaLesson } from "@tintelix/schema";

/** The answers worked out plainly: the robber's row and the coin row. The three robber runs agree. */
function answers(houses: number[], coins: number[], amount: number) {
  let prev = 0;
  let cur = 0;
  for (const m of houses) [prev, cur] = [cur, Math.max(cur, prev + m)];
  const fewest = [0, ...Array<number>(amount).fill(Infinity)];
  for (let a = 1; a <= amount; a++) for (const c of coins) if (c <= a) fewest[a] = Math.min(fewest[a]!, fewest[a - c]! + 1);
  const coinsAnswer = fewest[amount] === Infinity ? -1 : fewest[amount]!;
  return { slow: cur, memo: cur, pattern: cur, coins: coinsAnswer };
}
const preset = (id: string, label: string, houses: number[], coins: number[], amount: number, edge?: "empty" | "one" | "dupes" | "none" | "worst") => ({
  id,
  label,
  input: { houses, coins, amount },
  expect: null,
  expectByRun: answers(houses, coins, amount),
  ...(edge ? { edge } : {}),
});

/** Lesson 20: the call tree collapses once answers are remembered; a row fills left to right. */
export const dp1d: DsaLesson = {
  id: "dsa-dp-1d",
  home: "dsa",
  slug: "dp-1d",
  topic: "DP in one dimension",
  title: "Remember it, don't redo it",
  promise: "The call tree collapses once answers are remembered; a row fills left to right.",
  minutes: 15,
  level: 3,
  runs: {
    slow: { algo: "tryBoth", label: "Try both choices", listing: "both", time: "O(2ⁿ)", space: "O(n) stack", args: ["houses"] },
    memo: { algo: "remember", label: "With a memo", listing: "memo", time: "O(n)", space: "O(n)", args: ["houses"] },
    pattern: { algo: "fillRow", label: "Fill a row", listing: "row", time: "O(n)", space: "O(n), or O(1) keeping two cells", args: ["houses"] },
    coins: { algo: "coinRow", label: "Coin change row", listing: "coins", time: "O(amount × coins)", space: "O(amount)", args: ["coins", "amount"] },
  },
  presets: [
    preset("example", "5 houses · 11 from 1, 2, 5", [2, 7, 9, 3, 1], [1, 2, 5], 11),
    preset("long", "10 houses · 6 from 1, 3, 4", [5, 3, 8, 1, 9, 4, 7, 2, 6, 10], [1, 3, 4], 6, "worst"),
    preset("circle", "4 houses in a circle · 3 from 2", [5, 1, 1, 5], [2], 3, "none"),
    preset("same", "All the same · 7 from 2, 3", [4, 4, 4, 4, 4, 4], [2, 3], 7, "dupes"),
    preset("one", "One house · 0 from 1", [6], [1], 0, "one"),
    preset("empty", "No houses · 1 from 2", [], [2], 1, "empty"),
  ],
  input: {
    houses: { kind: "ints", label: "Money in each house", min: 0, max: 99, length: [0, 10] },
    coins: { kind: "ints", label: "Coins", min: 1, max: 20, length: [1, 5], distinct: true },
    amount: { kind: "int", label: "Amount", min: 0, max: 20 },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Remember it, don't redo it",
      short: "Houses",
      text: [
        "Houses stand in a row, each with some money. You can take from any houses you like, but never from two next door. What's the most you can take?",
        "Call the most from houses 0 to i **b(i)**. At house i there are two choices: skip it, and you have b(i − 1); or take it, skip its neighbour, and you have b(i − 2) plus its money.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "slow",
      part: "slow",
      title: "Try both choices",
      short: "Both",
      text: [
        "Write the choice straight down as a recursion and every call makes two more. b(2) is worked out inside b(3) and again inside b(4): {slowSteps} calls for 5 houses.",
        "It's the same tree as Fibonacci in lesson 8, and it nearly doubles with every house.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "memo",
      part: "pattern",
      title: "Remember each answer",
      short: "Memo",
      text: [
        "Keep a memo: the first time b(i) is worked out, write it down. The next time it's asked for, read it back instead of calling again. The tree collapses: {memoSteps} calls.",
        "That's **dynamic programming**: a big question built from smaller ones that repeat, each answered once.",
      ],
      run: "memo",
      preset: "example",
      predict: {
        at: { site: "return", nth: 2 },
        ask: "b(2) now needs b(0), which was worked out a moment ago. What happens?",
        options: ["It's read from the memo, with no calls below it", "b(0) runs again from scratch", "b(2) leaves house 0 out"],
        answer: 0,
        check: (f) => (f.site === "hit" ? 0 : f.site === "call" ? 1 : 2),
      },
    },
    {
      id: "row",
      part: "pattern",
      title: "Fill a row, left to right",
      short: "Row",
      text: [
        "Skip the recursion. b(i) only needs b(i − 1) and b(i − 2), so fill a row from the left: by the time you reach a cell, the two it reads are ready. {patternSteps} steps, one per house.",
        "Only the last two cells are ever read, so two numbers are enough: O(1) space.",
      ],
      run: "pattern",
      preset: "example",
    },
    {
      id: "coins",
      part: "pattern",
      title: "Another row: the fewest coins",
      short: "Coins",
      text: [
        "Same idea, different question: the fewest coins that add up to each amount, from 0 up. The last coin is one of the coins, so fewest[a] is 1 more than the best of fewest[a − coin].",
        "Each cell tries every coin and reads a cell to its left: {coinsSteps} steps, O(amount × coins). An amount no coins make stays ∞, and the answer is −1.",
      ],
      run: "coins",
      preset: "example",
    },
    {
      id: "compare",
      part: "pattern",
      title: "A row beats a tree",
      short: "Compare",
      text: ["10 houses. Trying both choices makes {slowSteps} calls; the row takes {patternSteps} steps. Add a house and the calls go up by more than half again; the row grows by one."],
      run: "pattern",
      preset: "long",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "A street that bends into a circle",
      short: "Breaks",
      text: [
        "Bend the street into a circle, and the first and last houses become neighbours. The row doesn't know that: here it takes houses 0 and 3, which now sit side by side.",
        "The cells mean \"the most from houses 0 to i\", and that meaning has no room for the wrap. Change the question instead: solve the row twice, without the first house and without the last, and keep the better. That's House Robber II.",
      ],
      run: "pattern",
      preset: "circle",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for one-dimensional DP",
      short: "Spot it",
      text: ["Reach for it when the answer for i can be built from answers for smaller i: the most so far, the fewest coins for an amount, the ways to decode a prefix. Say what one cell means first. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["House Robber and Coin Change are this lesson's two rows. Word Break and Decode Ways fill a row over a string's prefixes. Longest Increasing Subsequence reads every earlier cell, not just the last two."],
      run: "coins",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Say what one cell means, write how it follows from smaller cells, then fill them so every cell you read is ready: a memo top-down, or a row left to right. Each answer is worked out once, so 2ⁿ calls become n cells."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "A choice at every step, and the same smaller question keeps coming back: the most up to here, the fewest for this amount",
    reachFor: "DP: write the answer for i from smaller answers, then memoize the recursion or fill a row left to right",
    askYourself: "What does one cell mean, and which smaller cells does it need?",
    whyItWorks: "Each smaller answer is worked out once and reused, so 2ⁿ calls become n cells",
    trap: "Reading a cell before it's filled: fill in an order where everything a cell needs is already done",
  },
  practice: [
    { slug: "house-robber", core: true },
    { slug: "coin-change", core: true },
    { slug: "word-break", core: true },
    { slug: "decode-ways", core: true },
    { slug: "longest-increasing-subsequence", core: true },
  ],
  ask: ["Do you want the best value, the number of ways, or the choices themselves?", "Can the same item be used more than once (coins) or not (houses)?", "What should come back when nothing works: 0 or −1?"],
  buildsOn: ["dsa-recursion"],
  questions: [],
  cheatsheet: [
    { heading: "House Robber", text: ["best[i] = max(best[i − 1], best[i − 2] + money[i]). Fill left to right; keep two numbers for O(1) space."] },
    { heading: "Coin Change", text: ["fewest[0] = 0, the rest ∞. fewest[a] = min over coins c ≤ a of fewest[a − c] + 1. Still ∞ at the end means −1."] },
    { heading: "Top-down or bottom-up", text: ["A memo keeps the recursion and stores each answer; a row fills in order with no recursion. Same cells, same cost, but the row can't overflow the call stack."] },
  ],
};
