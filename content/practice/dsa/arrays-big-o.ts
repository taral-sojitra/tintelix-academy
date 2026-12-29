import type { Question } from "@tintelix/schema";

export const arraysBigOQuestions: Question[] = [
  {
    id: "abo-front-insert",
    lesson: "dsa-arrays-big-o",
    step: "insert",
    level: 1,
    type: "choice",
    prompt: "An array holds a million numbers. Roughly how much work is putting one more at the front?",
    options: ["About a million moves, one per item", "One step: it jumps straight to cell 0", "About 20 steps, halving each time"],
    answer: 0,
    why: "Cell 0 must be free first, so every item moves one cell right. The work grows with n: O(n).",
  },
  {
    id: "abo-prefix-zero",
    lesson: "dsa-arrays-big-o",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "Prefix sums: prefix[i] is the sum of the first i numbers, and the range from i to j − 1 is prefix[j] − prefix[i]. Why does prefix start with a 0, so prefix[0] is the sum of no numbers?",
    options: ["So a range from cell 0 has something to subtract", "So the sums can't grow too big to store", "To mark where the array ends"],
    answer: 0,
    why: "The window from 0 to j − 1 is prefix[j] − prefix[0]. Without the leading 0, a range that starts at cell 0 has nothing to subtract.",
  },
  {
    id: "abo-one-window",
    lesson: "dsa-arrays-big-o",
    step: "breaks",
    level: 2,
    type: "tradeoff",
    prompt: "You need the sum of one window, just once, and nothing else will be asked about this array. How do you get it?",
    options: [
      { text: "Add up that window directly", why: "One question doesn't repay a build: adding up the window once is never more work than building prefix sums over the whole array and then subtracting." },
      { text: "Build prefix sums, then subtract", why: "The build alone costs as much as the one answer it buys." },
      { text: "Build prefix sums and keep them for later", why: "Nothing else will be asked, and if the array changes they go stale anyway." },
    ],
    answer: 0,
  },
];
