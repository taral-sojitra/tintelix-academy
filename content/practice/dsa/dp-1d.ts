import type { Question } from "@tintelix/schema";

export const dp1dQuestions: Question[] = [
  {
    id: "dp-row-space",
    lesson: "dsa-dp-1d",
    step: "row",
    level: 2,
    type: "choice",
    prompt: "Filling the houses row left to right, b(i) reads only b(i − 1) and b(i − 2). How much space does it really need?",
    options: ["O(1): just the last two cells", "O(n): a cell for every house", "O(2ⁿ): one per call"],
    answer: 0,
    why: "Each cell is read only by the next two, so keeping the last two numbers is enough.",
  },
  {
    id: "dp-fewest-coins",
    lesson: "dsa-dp-1d",
    step: "coins",
    level: 2,
    type: "choice",
    prompt: "Filling the fewest coins for every amount from 0 up, with coins 1, 2 and 5: how is fewest[a] worked out?",
    options: ["1 more than the best of fewest[a − coin]", "fewest[a − 1] plus 1, every time", "Take the biggest coin that fits, then repeat"],
    answer: 0,
    why: "The last coin is one of the coins, so try each: the rest, a − coin, is a smaller amount already filled in.",
  },
  {
    id: "dp-circle",
    lesson: "dsa-dp-1d",
    step: "breaks",
    level: 3,
    type: "tradeoff",
    prompt: "The houses stand in a circle, so the first and last are neighbours. How do you find the most you can take?",
    options: [
      { text: "Solve the row without the first house, then without the last, and keep the better", why: "Each run is an ordinary row, and the two ends can never both be taken." },
      { text: "Fill the row as usual and hope the two ends aren't both taken", why: "The row doesn't know about the wrap, and here it takes houses 0 and 3, side by side." },
      { text: "Try both choices at every house, as a plain recursion", why: "It can be made to respect the wrap, but it nearly doubles with every house." },
    ],
    answer: 0,
  },
];
