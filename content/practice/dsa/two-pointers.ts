import type { Question } from "@tintelix/schema";

export const twoPointersQuestions: Question[] = [
  {
    id: "tp-why-drop",
    lesson: "dsa-two-pointers",
    step: "why",
    level: 2,
    type: "choice",
    prompt: "On sorted numbers, lo's number plus hi's number is too big. Why is it safe to drop hi's number for good?",
    options: ["lo's number is the smallest left, so hi's is too big with every partner", "The largest number in a list is never part of a pair", "hi always moves first, whatever the sum turns out to be"],
    answer: 0,
    why: "Any other partner for hi's number is at least as big as lo's, so every sum with it is too big. It can't be in the answer.",
  },
  {
    id: "tp-dedupe-space",
    lesson: "dsa-two-pointers",
    step: "dedupe",
    level: 1,
    type: "choice",
    prompt: "A reader and a writer remove the duplicates from sorted numbers. How much extra space does that take?",
    options: ["O(1): it rewrites the same array in place", "O(n): a second array for the numbers kept", "O(n): a set of the numbers already seen"],
    answer: 0,
    why: "The writer overwrites the front of the same array as the reader moves on, so nothing grows with n.",
  },
  {
    id: "tp-unsorted-positions",
    lesson: "dsa-two-pointers",
    step: "breaks",
    level: 2,
    type: "tradeoff",
    prompt: "Two Sum on unsorted numbers, and you must return the pair's original positions. Which way?",
    options: [
      { text: "One pass with a map", why: "O(n) time and the positions are kept, for O(n) space." },
      { text: "Sort, then two pointers from the ends", why: "Sorting costs O(n log n) and moves the numbers, so the positions found aren't the original ones." },
      { text: "Two pointers on the numbers as they are", why: "Without the order, dropping an end can skip the answer: on 3, 8, 1, 9, 4, 6 with target 10 the pointers meet without trying 1 + 9." },
    ],
    answer: 0,
  },
];
