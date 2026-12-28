import type { Question } from "@tintelix/schema";

export const spottingPatternsQuestions: Question[] = [
  {
    id: "spot-keyword",
    lesson: "dsa-spotting-patterns",
    step: "slow",
    level: 2,
    type: "choice",
    prompt: "\"Find two numbers that add up to the target\", in a list that isn't sorted. Why does guessing two pointers fail?",
    options: ["Two pointers needs sorted numbers", "Two pointers can't find sums", "The list is too short for two pointers to work"],
    answer: 0,
    why: "Pair and sum are keywords, not signals. The inward walk relies on order, so on 1, 4, 2, 3 it misses both pairs.",
  },
  {
    id: "spot-too-slow",
    lesson: "dsa-spotting-patterns",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Checking every pair gets every tiny case you work by hand right. Which check shows it's too slow?",
    options: ["Its speed against the input size n", "A second tiny case with duplicates", "Running it on an empty list"],
    answer: 0,
    why: "It's right, just slow, so no hand check can rule it out. With 100,000 numbers it's 5 billion checks against 100,000 for one pass.",
  },
  {
    id: "spot-routine",
    lesson: "dsa-spotting-patterns",
    step: "spot",
    level: 1,
    type: "order",
    prompt: "Put the routine for a new problem in order.",
    items: ["List the signals in the input and question", "Guess the pattern they point to", "Check the guess: a tiny case by hand, then its speed against n", "Write the real code"],
    why: "Signals first, then a guess, then the checks that catch a wrong or slow guess, all before the real code.",
  },
];
