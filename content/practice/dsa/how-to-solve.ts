import type { Question } from "@tintelix/schema";

export const howToSolveQuestions: Question[] = [
  {
    id: "hts-which-clarify",
    lesson: "dsa-how-to-solve",
    step: "clarify",
    level: 1,
    type: "choice",
    prompt: "Clarifying Two Sum (find two numbers in a list that add up to a target): which question decides how fast the solution must be?",
    options: ["How long can the list be?", "Can one number be used twice?", "Can there be no answer?"],
    answer: 0,
    why: "A list of up to 10,000 numbers rules out checking every pair. The others change what you return, not how fast you must get there.",
  },
  {
    id: "hts-pairs",
    lesson: "dsa-how-to-solve",
    step: "count",
    level: 2,
    type: "choice",
    prompt: "16 numbers, and no two of them add up to the target. How many pairs does checking every pair look at before giving up?",
    options: ["120", "136", "240"],
    answer: 0,
    why: "n numbers have n × (n − 1) ÷ 2 pairs: 16 × 15 ÷ 2 = 120. A number can't pair with itself (that's 136), and each pair is checked once, not once from each end (that's 240).",
  },
  {
    id: "hts-six-steps",
    lesson: "dsa-how-to-solve",
    step: "test",
    level: 1,
    type: "order",
    prompt: "Put the six steps for solving a problem in order.",
    items: ["Restate it as input, work, output", "Ask the questions that change the tool", "Work examples by hand, edges included", "Start from the brute force and its cost", "Write a short plan, then the code", "Trace your examples through the code"],
    why: "Understand it, pin it down and work examples before choosing a tool; code from a plan; then test with the examples you already wrote.",
  },
];
