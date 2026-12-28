import type { Question } from "@tintelix/schema";

export const greedyIntervalsQuestions: Question[] = [
  {
    id: "gr-merge-way",
    lesson: "dsa-greedy-intervals",
    step: "compare",
    level: 2,
    type: "tradeoff",
    prompt: "You must merge the overlapping bookings among thousands. Which way?",
    options: [
      { text: "Sort by start, then sweep once", why: "O(n log n): after the sort, nothing later can reach back into a closed block." },
      { text: "Compare every pair, restarting after each merge", why: "Every merge sends it back to the start: up to n² per merge." },
      { text: "Sweep once in the order they were booked", why: "Unsorted, a later booking can overlap a block already closed." },
    ],
    answer: 0,
  },
  {
    id: "gr-coins-wrong",
    lesson: "dsa-greedy-intervals",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Biggest coin first, with coins 1, 3 and 4. Which amount does it make with more coins than it needs?",
    options: ["6", "7", "8"],
    answer: 0,
    why: "6: it takes 4 + 1 + 1, but 3 + 3 uses two. 7 is 4 + 3 and 8 is 4 + 4, already the fewest. Without a proof that greedy is safe, use the DP row.",
  },
  {
    id: "gr-when",
    lesson: "dsa-greedy-intervals",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "When is a greedy method the right tool?",
    options: ["When its choice is provably never a mistake", "Whenever it runs faster than a DP row", "Whenever the input is already sorted"],
    answer: 0,
    why: "Greedy never goes back, so it's right only when you can show the obvious choice is never a mistake. A small counterexample means DP.",
  },
];
