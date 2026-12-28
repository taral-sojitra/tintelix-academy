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
    prompt: "Biggest coin first makes 6 from coins 1, 3 and 4 as 4 + 1 + 1. What's wrong with that?",
    options: ["3 + 3 uses one coin fewer", "4 + 1 + 1 doesn't make 6", "Nothing: biggest first is always fewest"],
    answer: 0,
    why: "Taking the 4 looked best and ruled out 3 + 3, and greedy never goes back. Without a proof, use the DP row.",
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
