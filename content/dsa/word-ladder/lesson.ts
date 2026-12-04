import type { DsaLesson, Frame } from "@tintelix/schema";

const apart = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
/** The answer worked out plainly: breadth first with a seen set. Every run that finishes agrees. */
function shortest(begin: string, end: string, words: string[]) {
  const seen = new Set([begin]);
  for (let level = [begin], n = 1; level.length; n++) {
    if (level.includes(end)) return n;
    const next: string[] = [];
    for (const w of level)
      for (const x of words)
        if (!seen.has(x) && apart(w, x)) {
          seen.add(x);
          next.push(x);
        }
    level = next;
  }
  return 0;
}
const preset = (id: string, label: string, begin: string, end: string, words: string[], edge?: "empty" | "one" | "none" | "worst") => {
  const v = shortest(begin, end, words);
  return { id, label, input: { begin, end, words }, expect: null, expectByRun: { slow: v, bug: v, pattern: v }, ...(edge ? { edge } : {}) };
};
type Queue = Extract<Frame["structs"][string], { kind: "queue" }>;

/** Lesson 24: Word Ladder through all six steps: a hidden graph, BFS, a bug and its fix. */
export const wordLadder: DsaLesson = {
  id: "dsa-word-ladder",
  home: "dsa",
  slug: "word-ladder",
  topic: "A hard problem, start to finish",
  title: "From hit to cog, a letter at a time",
  promise: "Word Ladder through all six steps: a hidden graph, BFS and a bug.",
  minutes: 20,
  level: 3,
  runs: {
    slow: { algo: "everyLadder", label: "Every ladder", listing: "every", time: "O(n!) at worst", space: "O(n)" },
    bug: { algo: "noSeen", label: "BFS, first version", listing: "no-seen", time: "never ends with no ladder", space: "grows without end", endless: ["nocog"] },
    pattern: { algo: "withSeen", label: "BFS with a seen set", listing: "seen", time: "O(n² · L)", space: "O(n)" },
  },
  presets: [
    preset("example", "hit → cog, 6 words", "hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"]),
    preset("nocog", "cog isn't in the list", "hit", "cog", ["hot", "dot", "dog", "lot", "log"], "none"),
    preset("cube", "aaa → bbb, every mix of a and b", "aaa", "bbb", ["baa", "aba", "aab", "bba", "bab", "abb", "bbb"], "worst"),
    preset("one", "One change: hit → hot", "hit", "hot", ["hot"], "one"),
    preset("empty", "No words at all", "hit", "cog", [], "empty"),
  ],
  input: {
    begin: { kind: "text", label: "Begin word", alphabet: "a-z", length: [1, 4] },
    end: { kind: "text", label: "End word", alphabet: "a-z", length: [1, 4] },
    words: { kind: "words", label: "Word list", count: [0, 10], wordLength: [1, 4] },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "From hit to cog, a letter at a time",
      short: "Problem",
      text: [
        "Word Ladder, a LeetCode Hard: turn hit into cog by changing one letter at a time. Every word after hit must be in the list. How many words are in the shortest ladder? If there's none, answer 0.",
        "This lesson takes it through lesson 1's six steps, then through a bug and its fix, the way a real interview goes.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "restate",
      part: "method",
      title: "Step 1: say it back in your own words",
      short: "Restate",
      text: ["Start at hit. Each move changes exactly one letter, and the new word must be in the list. Find the fewest words, counting hit and cog, that get from hit to cog."],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "clarify",
      part: "method",
      title: "Step 2: ask the questions that change the tool",
      short: "Clarify",
      text: [
        "Must the end word be in the list? Yes; if it isn't, the answer is 0. Is the begin word? It doesn't matter. Are all the words the same length? Yes. Do we count words or changes? Words: hit → hot → dot → dog → cog is 5 words for 4 changes.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "examples",
      part: "method",
      title: "Step 3: work through examples by hand",
      short: "Examples",
      text: [
        "hit → hot → dot → dog → cog is 5 words, and so is hit → hot → lot → log → cog. Take cog out of the list and no ladder ends there: 0. With just hot in the list, hit → hot is 2.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
      note: { kind: "tip", text: "Keep the 0 case: it's the one that catches the bug later." },
    },
    {
      id: "slow",
      part: "slow",
      title: "Step 4: start with the brute force",
      short: "Brute force",
      text: [
        "Try every ladder: from each word, step to every word one letter away that isn't already on the ladder, and keep the shortest that reaches cog. {slowSteps} checks here.",
        "It's right, but the number of ladders explodes as the list grows. What's being asked is the fewest moves, and that's the signal.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "graph",
      part: "pattern",
      title: "The words are a graph",
      short: "Graph",
      text: [
        "Make each word a node, and join two words when they're one letter apart. A ladder is a path, and the shortest ladder is the path with the fewest edges: breadth first search from lesson 16, level by level from hit.",
        "Keep a seen set, so a word joins the queue only once. {patternSteps} steps here.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "pop", nth: 3 },
        ask: "dot comes off the queue. In the list, it's one letter from hot, lot and dog. Which join the queue?",
        options: ["Only dog", "hot, lot and dog", "lot and dog"],
        answer: 0,
        check: (f) => {
          const q = (f.structs.queue as Queue).items;
          return q.includes("hot") ? 1 : q.filter((x) => x === "lot").length > 1 ? 2 : q.includes("dog") ? 0 : 2;
        },
      },
    },
    {
      id: "code",
      part: "breaks",
      title: "Step 5: write it, and meet the bug",
      short: "Code",
      text: [
        "The first version written in an interview often forgets the seen set: pop a word, push every word one letter away. Run the tests. The two examples pass, but the one with no cog never finishes.",
        "With a ladder to find, the first version gets there anyway, just slowly. With none, the queue never empties.",
      ],
      run: "bug",
      preset: "nocog",
      to: { site: "pop", nth: 12 },
    },
    {
      id: "debug",
      part: "method",
      title: "Find the bug: count, trace, print",
      short: "Debug",
      text: [
        "1. Count the failing tests: one, the case with no answer. 2. Trace it by hand: hit, then hot, then dot and lot, then hot again. 3. Add a print of the queue's length each time round: it never shrinks.",
        "The × counts on the words say the same: they keep climbing, because hot, dot and lot come back again and again and nothing remembers they've been queued. That's the missing seen set.",
      ],
      run: "bug",
      preset: "nocog",
      from: { site: "pop", nth: 12 },
      to: { site: "pop", nth: 24 },
    },
    {
      id: "test",
      part: "method",
      title: "Step 6: fix it and test again",
      short: "Test",
      text: [
        "Add the seen set: a word joins the queue once. Run every test again. The no-cog case now empties the queue and answers 0 in {patternSteps} steps, and the examples still give 5 and 2.",
      ],
      run: "pattern",
      preset: "nocog",
    },
    {
      id: "compare",
      part: "pattern",
      title: "Level by level beats every ladder",
      short: "Compare",
      text: ["aaa to bbb, where every mix of a and b is a word: trying every ladder takes {slowSteps} checks, breadth first {patternSteps} steps."],
      run: "pattern",
      preset: "cube",
      compare: ["slow", "pattern"],
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn: Word Ladder on LeetCode",
      short: "Practice",
      text: [
        "Word Ladder is this lesson's problem. On LeetCode the list can hold 5,000 words, so finding neighbours by comparing with every word gets slow: try each of the 26 letters in each position and look the result up in a set. Minimum Genetic Mutation is the same search over genes.",
      ],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Take a hard problem through the same six steps. Here the signal was the fewest moves, which hid a graph, and BFS found it level by level. When a test hangs, count the failures, trace the smallest one by hand, then print. A search with no seen set loops when there's no answer."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  practice: [
    { slug: "word-ladder", core: false },
    { slug: "minimum-genetic-mutation", core: false },
  ],
  ask: ["Must the end word be in the list?", "Do you count words or changes?", "How long can the list get, and how long are the words?"],
  buildsOn: ["dsa-bfs-dfs", "dsa-spotting-patterns"],
  questions: [],
  cheatsheet: [
    { heading: "Word Ladder", text: ["Queue (begin, 1); seen = {begin}. Pop (w, n); if w is the end, return n. Push each unseen word one letter from w as (next, n + 1), marking it seen. Empty queue: 0."] },
    { heading: "Faster neighbours", text: ["Put the list in a set. For each position, try all 26 letters and keep the results that are in the set: O(26 · L) per word instead of O(n · L)."] },
    { heading: "Debugging a hang", text: ["Count the failing tests, trace the smallest by hand, then print what should shrink (the queue). Something that keeps coming back is missing a seen set."] },
  ],
};
