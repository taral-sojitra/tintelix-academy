import type { DsaLesson } from "@tintelix/schema";

/** Each run's answer worked out with plain code: matches by startsWith, and nodes as the count of distinct beginnings. */
function answers(words: string[], prefix: string) {
  const matches = words.filter((w) => w.startsWith(prefix)).sort();
  const beginnings = new Set(words.flatMap((w) => [...w].map((_, i) => w.slice(0, i + 1))));
  return { slow: matches, build: beginnings.size, pattern: matches };
}
const WORDS = ["car", "card", "care", "cart", "cat", "dog", "dot"];
const preset = (id: string, label: string, words: string[], prefix: string, edge?: "empty" | "one" | "none" | "worst") => ({
  id,
  label,
  input: { words, prefix },
  expect: null,
  expectByRun: answers(words, prefix),
  ...(edge ? { edge } : {}),
});

/** Lesson 15: words share prefixes along one path; autocomplete lists what's below. */
export const tries: DsaLesson = {
  id: "dsa-tries",
  home: "dsa",
  slug: "tries",
  topic: "Tries",
  title: "Autocomplete in a few steps",
  promise: "Words share prefixes along one path; autocomplete lists what's below.",
  minutes: 12,
  level: 2,
  runs: {
    slow: { algo: "scanWords", label: "Check every word", listing: "scan", time: "O(n · p)", space: "O(1)" },
    build: { algo: "buildTrie", label: "Build the trie", listing: "build", time: "O(total letters)", space: "O(total letters)", args: ["words"] },
    pattern: { algo: "autocomplete", label: "Walk the trie", listing: "trie", time: "O(p + matches below)", space: "O(total letters)" },
  },
  presets: [
    preset("example", "car, card, care… · car", WORDS, "car"),
    preset("none", "Same words · cow", WORDS, "cow", "none"),
    preset("all", "Same words · empty prefix", WORDS, ""),
    preset("worst", "inter, interact… · interv", ["inter", "interact", "interest", "internal", "internet", "interval", "into", "intro"], "interv", "worst"),
    preset("one", "One word · a", ["a"], "a", "one"),
    preset("empty", "No words · a", [], "a", "empty"),
  ],
  input: {
    words: { kind: "words", label: "Words", count: [0, 8], wordLength: [1, 8] },
    prefix: { kind: "text", label: "Typed so far", alphabet: "a-z", length: [0, 8] },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Autocomplete",
      short: "Autocomplete",
      text: ["Type car, and the box offers card, care and cart. Given a list of words, which ones start with what's been typed?"],
      run: "slow",
      preset: "example",
      to: "start",
    },
    {
      id: "scan",
      part: "slow",
      title: "Check every word",
      short: "Every word",
      text: ["Compare the typed letters with the start of every word: {slowSteps} letters compared. Every word is checked, even dog and dot, which can't possibly match."],
      run: "slow",
      preset: "example",
    },
    {
      id: "build",
      part: "pattern",
      title: "A tree of letters",
      short: "Build",
      text: [
        "A **trie** stores words letter by letter along paths from the root. Words that share a beginning share its path: car, card, care and cart all run through c, a, r. A second outline marks a letter that ends a word.",
        "{buildSteps} letters go in, but only 11 nodes come out, because shared beginnings are stored once.",
      ],
      run: "build",
      preset: "example",
      predict: {
        at: { site: "end", nth: 1 },
        ask: "car is in. card comes next. What happens at c, a and r?",
        options: ["It follows the nodes already there", "It adds new nodes", "It starts a new branch at the root"],
        answer: 0,
        check: (f) => (f.site === "follow" ? 0 : f.site === "add" ? 1 : 2),
      },
    },
    {
      id: "walk",
      part: "pattern",
      title: "Walk down, then collect",
      short: "Autocomplete",
      text: [
        "Walk down c, a, r from the root: one step per typed letter, however many words are stored. Every word below that node starts with car, so collect them all.",
        "That's {patternSteps} steps, and dog and dot are never looked at.",
      ],
      run: "pattern",
      preset: "example",
    },
    {
      id: "compare",
      part: "pattern",
      title: "Long shared beginnings",
      short: "Compare",
      text: ["Eight words starting inter-, prefix interv: checking every word compares {slowSteps} letters; the trie walks 6 steps and finds one word below: {patternSteps} in all."],
      run: "pattern",
      preset: "worst",
      compare: ["slow", "pattern"],
    },
    {
      id: "missing",
      part: "pattern",
      title: "When nothing matches",
      short: "No match",
      text: ["c, then o: there's no o under c, so nothing starts with cow. The walk stops after {patternSteps} steps, without touching a single word."],
      run: "pattern",
      preset: "none",
    },
    {
      id: "breaks",
      part: "breaks",
      title: "Speed, paid for in memory",
      short: "Breaks",
      text: [
        "Every node keeps its own table of children. Eight words make 22 nodes here, and real dictionaries make millions.",
        "If you only ever ask whether a whole word exists, a hash set is smaller and just as fast. Tries earn their memory when the question is about beginnings.",
      ],
      run: "build",
      preset: "worst",
      from: "end",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for a trie",
      short: "Spot it",
      text: ["Reach for a trie when many words are searched by how they begin: autocomplete, prefix counts, spell checks letter by letter. The card sums it up."],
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
        "Implement Trie builds this lesson's insert and search. Search Suggestions System is autocomplete, three suggestions at a time. Design Add and Search Words lets a dot match any letter, so the walk branches.",
      ],
      run: "build",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["A trie stores words along paths of letters, shared beginnings stored once. Finding a prefix takes one step per letter, however many words there are; everything below it starts with that prefix. The price is memory."],
      run: "pattern",
      preset: "all",
      from: "end",
    },
  ],
  card: {
    signal: "Many words searched by how they begin: autocomplete, prefix counts, letter-by-letter checks",
    reachFor: "A trie: a tree of letters in which words share the path of their common beginning",
    askYourself: "Is the question about how words begin, or only whether a whole word exists?",
    whyItWorks: "Finding a prefix takes one step per letter typed, however many words are stored",
    trap: "Every node holds a table of children, so tries are memory-hungry; whole-word lookups need only a set",
  },
  practice: [
    { slug: "implement-trie-prefix-tree", core: true },
    { slug: "search-suggestions-system", core: false },
    { slug: "design-add-and-search-words-data-structure", core: true },
    { slug: "word-search-ii", core: false },
  ],
  ask: ["Only lowercase letters, or any characters?", "Do you need the matches in order, or how many?", "Are the words fixed, or do new ones arrive?"],
  buildsOn: ["dsa-strings", "dsa-binary-trees"],
  questions: [],
  cheatsheet: [
    { heading: "Node", text: ["A table of children (a map, or an array of 26) and a flag for \"a word ends here\"."] },
    { heading: "Insert and search", text: ["Walk letter by letter, adding missing children when inserting. O(word length), whatever the number of words."] },
    { heading: "Prefix questions", text: ["Walk the prefix, then explore below: every word under that node starts with it. Keep a count on each node for \"how many start with\"."] },
  ],
};
