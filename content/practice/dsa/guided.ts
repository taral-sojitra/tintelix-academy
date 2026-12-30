import type { Question } from "@tintelix/schema";

type Guided = Extract<Question, { type: "guided" }>;
type Parts = Omit<Guided, "id" | "lesson" | "step" | "level" | "type">;

/**
 * Guided solve: one for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals), on the lesson's own
 * problem. Seven checkpoints follow lesson 1's six steps: restate, clarify, an edge case, the brute force's time, the
 * pattern, the code's order and a traced test. Written answers are listed first; the card shuffles every option.
 */
const guided = (slug: string, parts: Parts): Guided => ({ id: `guided-${slug}`, lesson: `dsa-${slug}`, step: "practice", level: 3, type: "guided", ...parts });

export const guidedQuestions: Question[] = [
  guided("two-pointers", {
    prompt: "In a sorted list of numbers, find the positions of two numbers that add up to the target, or nothing if no two do.",
    run: "pattern",
    leetcode: "two-sum-ii-input-array-is-sorted",
    restate: {
      options: [
        "Return two different positions whose numbers add up to the target, or nothing if no pair does.",
        "Return the two numbers themselves that add up to the target.",
        "Return every pair of positions whose numbers add up to the target.",
      ],
      answer: 0,
      why: "The answer is two positions, not the numbers at them, and one pair is enough.",
    },
    clarify: {
      options: ["Is the list sorted?", "Can one position be used twice?", "Are the numbers stored as text or as numbers?", "Should the answer be printed or returned?"],
      answer: [0, 1],
      why: "Sorted order is what lets two pointers walk inward, and whether a position can count twice decides when the walk stops.",
    },
    edge: { preset: "empty", label: "an empty list, target 5", wrong: [[0, 0], -1], why: "With no numbers there's no pair, so the answer is nothing, the same as when no two numbers fit." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"], answer: 2, why: "Trying every pair checks about n² / 2 pairs: fine for ten numbers, slow for a hundred thousand." },
    pattern: { misses: ["dsa-sliding-window", "dsa-stacks-queues", "dsa-heaps"], why: "Sorted, and looking for a pair: start at both ends, and move the one end that can bring the sum closer." },
    code: { ts: [9, 13], py: [7, 10] },
    test: { label: "1, 3, 5, 6, 7 → 11", input: { nums: [1, 3, 5, 6, 7], target: 11 }, wrong: [[1, 4], [2, 4]] },
  }),
];
