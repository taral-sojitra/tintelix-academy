import type { Algo } from "@tintelix/dsa";
import type { Question } from "@tintelix/schema";
import * as twoPointers from "./bug-algos/two-pointers";

type Bug = Extract<Question, { type: "bug" }>;
type Change = Bug["change"];
type FailsOn = { preset: string } | { input: { label: string; value: Record<string, unknown> } };

/**
 * Find the bug: one bug for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals). Each is the code a
 * step of the lesson shows, with one line changed in each language. A card shows the changed code, what it should do and
 * one input with its right answer; the learner taps the wrong line, then watches the buggy run go wrong.
 */
const bug = (slug: string, step: string, run: string, failsOn: FailsOn, prompt: string, change: Change, why: string): Bug => ({
  id: `bug-${slug}`,
  lesson: `dsa-${slug}`,
  step,
  level: 2,
  type: "bug",
  prompt,
  run,
  ...failsOn,
  change,
  why,
});

export const bugQuestions: Question[] = [
  bug(
    "two-pointers",
    "inward",
    "pattern",
    { input: { label: "1, 3, 4, 6 → 8", value: { nums: [1, 3, 4, 6], target: 8 } } },
    "Find the positions of two different numbers in a sorted list that add up to the target, or nothing if no two do.",
    { ts: ["while (lo < hi) {", "while (lo <= hi) { // @bad"], py: ["while lo < hi:", "while lo <= hi:  # @bad"] },
    "With lo <= hi the loop runs once more when lo meets hi, so a number is added to itself: 4 + 4 makes 8 from one 4. The loop must stop when the pointers meet.",
  ),
];

/** Each bug's buggy run, by question id: a copy of the lesson's algorithm with the same change, recording a `bad` move on the changed line. */
export const bugAlgos: Record<string, Algo> = {
  "bug-two-pointers": twoPointers.overlap as Algo,
};
