import type { Question } from "@tintelix/schema";

export const wordLadderQuestions: Question[] = [
  {
    id: "wl-count-words",
    lesson: "dsa-word-ladder",
    step: "clarify",
    level: 1,
    type: "choice",
    prompt: "In Word Ladder, the shortest ladder from hit to cog is hit → hot → dot → dog → cog. What's the answer?",
    options: ["5", "4", "3"],
    answer: 0,
    why: "Word Ladder counts words, not changes: hit, hot, dot, dog and cog are 5 words, made by 4 changes.",
  },
  {
    id: "wl-debug-first",
    lesson: "dsa-word-ladder",
    step: "debug",
    level: 2,
    type: "tradeoff",
    prompt: "Your breadth first search passes the examples, but the test with no ladder never finishes. What do you do first?",
    options: [
      { text: "Trace that test by hand, and print the queue", why: "The trace shows hot coming back again and again, and the queue's length never shrinks: no seen set." },
      { text: "Rewrite it as a depth first search, which can't loop", why: "With the same missing seen set, a depth first search loops too." },
      { text: "Add more tests that have a ladder", why: "Those already pass; the bug only shows when there's no answer." },
    ],
    answer: 0,
  },
  {
    id: "wl-why-bfs",
    lesson: "dsa-word-ladder",
    step: "compare",
    level: 2,
    type: "choice",
    prompt: "With the words as a graph, why breadth first rather than depth first for the shortest ladder?",
    options: ["It reaches each word by the fewest moves first", "It needs less memory on every graph", "Depth first can't follow edges between words"],
    answer: 0,
    why: "Breadth first goes level by level from hit, so the first time it reaches cog is by the fewest moves.",
  },
];
