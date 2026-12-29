import type { Question } from "@tintelix/schema";

export const slidingWindowQuestions: Question[] = [
  {
    id: "sw-fixed-cost",
    lesson: "dsa-sliding-window",
    step: "slide",
    level: 1,
    type: "choice",
    prompt: "A window k letters wide slides across n letters, keeping a count of vowels. About how much work is that?",
    options: ["About n: one letter in and one out per slide", "About n × k: each window counted afresh", "About k: only the first window costs"],
    answer: 0,
    why: "Filling the first window takes k steps; each slide after that adds one letter and removes one, so the total grows with n, not n × k.",
  },
  {
    id: "sw-each-once",
    lesson: "dsa-sliding-window",
    step: "busy",
    level: 2,
    type: "choice",
    prompt: "Finding the longest run with no repeated letter in bbbbb, every new b pushes the old one out of the window. Why is that still O(n)?",
    options: ["Each b enters the window once and leaves at most once", "Repeated letters are skipped without a look", "Dropping a letter costs nothing, so only additions count"],
    answer: 0,
    why: "Shrinking can be busy, but no letter is dropped twice: at most n entries and n exits, so at most 2n moves.",
  },
  {
    id: "sw-negatives",
    lesson: "dsa-sliding-window",
    step: "breaks",
    level: 3,
    type: "tradeoff",
    prompt: "Find a run of neighbouring numbers that adds up to exactly k, where some numbers are negative. Which tool?",
    options: [
      { text: "A running sum in a map", why: "It counts the runs ending at each number whatever their signs, in one pass." },
      { text: "A window that shrinks when the sum is too big", why: "With negatives, growing can bring the sum back down, so too big doesn't mean shrink." },
      { text: "Try every start and every end", why: "It works, but it's O(n²) when a running sum takes one pass." },
    ],
    answer: 0,
  },
];
