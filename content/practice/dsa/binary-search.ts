import type { Question } from "@tintelix/schema";

export const binarySearchQuestions: Question[] = [
  {
    id: "bs-round",
    lesson: "dsa-binary-search",
    step: "halve",
    level: 1,
    type: "order",
    prompt: "Put one round of binary search on sorted numbers in order.",
    items: ["Look at the middle of the range lo to hi", "Compare that number with the target", "Move lo or hi past the middle, dropping a half"],
    why: "Each round probes the middle, compares, and keeps only the half that can still hold the target.",
  },
  {
    id: "bs-billion",
    lesson: "dsa-binary-search",
    step: "compare",
    level: 2,
    type: "number",
    prompt: "About how many probes does binary search need to find a number among a billion sorted numbers?",
    answer: 30,
    unit: "probes",
    trap: 1000000000,
    why: "Each probe halves the range, and a billion halves to 1 in about 30 steps, since 2 to the power 30 is about a billion. A million takes about 20.",
  },
  {
    id: "bs-flips-once",
    lesson: "dsa-binary-search",
    step: "answer",
    level: 3,
    type: "choice",
    prompt: "There's no list, yet binary search finds the whole square root of 1,000,000. What makes that possible?",
    options: ["If a guess squared is at most 1,000,000, so is every smaller guess", "1,000,000 is a perfect square, so some guess hits it exactly", "Square roots of big numbers are always whole"],
    answer: 0,
    why: "The yes/no question \"is this guess squared at most 1,000,000?\" flips once as the guess grows, so each guess rules out half the answers.",
  },
];
