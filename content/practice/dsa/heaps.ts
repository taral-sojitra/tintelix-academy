import type { Question } from "@tintelix/schema";

export const heapsQuestions: Question[] = [
  {
    id: "heap-children",
    lesson: "dsa-heaps",
    step: "push",
    level: 2,
    type: "choice",
    prompt: "A heap is packed into an array, with positions counted from 0. Where are the children of the value at position 3?",
    options: ["Positions 7 and 8", "Positions 4 and 5", "Positions 6 and 7"],
    answer: 0,
    why: "The children of position i sit at 2i + 1 and 2i + 2: 2 × 3 + 1 = 7 and 2 × 3 + 2 = 8.",
  },
  {
    id: "heap-kth-largest",
    lesson: "dsa-heaps",
    step: "compare",
    level: 2,
    type: "tradeoff",
    prompt: "You need the 10th largest of a million numbers. Which way?",
    options: [
      { text: "Keep a heap of the 10 biggest so far, smallest on top", why: "Most numbers cost one comparison with the top: O(n log k), holding just 10." },
      { text: "Scan for the biggest and set it aside, 10 times", why: "Ten passes over a million numbers: about n × k comparisons." },
      { text: "Push all million into a heap, then pop 10", why: "It works, but it holds all n numbers when 10 will do." },
    ],
    answer: 0,
  },
  {
    id: "heap-find-value",
    lesson: "dsa-heaps",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "A heap holds a million numbers. How long does checking whether 42 is among them take?",
    options: ["O(n): below the top, values sit anywhere", "O(log n): follow one path down from the top", "O(1): the top is always ready"],
    answer: 0,
    why: "The heap only orders parents above children, so 42 could be in any cell below the top: every cell may need a look.",
  },
];
