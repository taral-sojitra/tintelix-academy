import type { Algo } from "@tintelix/dsa";
import type { Question } from "@tintelix/schema";
import * as arrays from "./bug-algos/arrays-big-o";
import * as binarySearch from "./bug-algos/binary-search";
import * as hashing from "./bug-algos/hashing";
import * as slidingWindow from "./bug-algos/sliding-window";
import * as strings from "./bug-algos/strings";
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
    "arrays-big-o",
    "prefix",
    "pattern",
    { preset: "example" },
    "Return the sum of every run of k neighbouring numbers, from left to right, using prefix sums.",
    { ts: ["for (let i = 0; i + k <= nums.length; i++) {", "for (let i = 0; i + k < nums.length; i++) { // @bad"], py: ["for i in range(len(nums) - k + 1):", "for i in range(len(nums) - k):  # @bad"] },
    "The last window starts at n − k, and it ends exactly at the last number, so its start must be allowed: the loop needs i + k to reach n, not stop just below it. One window short is the classic off-by-one.",
  ),
  bug(
    "strings",
    "counts",
    "counts",
    { preset: "listen" },
    "Say whether the second word uses exactly the same letters as the first, each as many times.",
    { ts: ["counts.set(ch, (counts.get(ch) ?? 0) - 1); // @uncount", "counts.set(ch, (counts.get(ch) ?? 0) + 1); // @bad"], py: ["counts[ch] = counts.get(ch, 0) - 1  # @uncount", "counts[ch] = counts.get(ch, 0) + 1  # @bad"] },
    "The second loop must take each letter of the second word away, so matching letters cancel back to 0. Adding them again doubles every count, and no count can end at 0.",
  ),
  bug(
    "hashing",
    "one-pass",
    "pattern",
    { preset: "example" },
    "Find the positions of two numbers that add up to the target in one pass, or nothing if no two do.",
    { ts: ["seen.set(nums[i], i); // @store", "seen.set(need, i); // @bad"], py: ["seen[x] = i  # @store", "seen[need] = i  # @bad"] },
    "The map must remember the numbers already seen, so a later number can look up the partner it needs. Storing each number's need instead fills the map with numbers that were never in the list.",
  ),
  bug(
    "two-pointers",
    "inward",
    "pattern",
    { input: { label: "1, 3, 4, 6 → 8", value: { nums: [1, 3, 4, 6], target: 8 } } },
    "Find the positions of two different numbers in a sorted list that add up to the target, or nothing if no two do.",
    { ts: ["while (lo < hi) {", "while (lo <= hi) { // @bad"], py: ["while lo < hi:", "while lo <= hi:  # @bad"] },
    "With lo <= hi the loop runs once more when lo meets hi, so a number is added to itself: 4 + 4 makes 8 from one 4. The loop must stop when the pointers meet.",
  ),
  bug(
    "sliding-window",
    "grow-shrink",
    "pattern",
    { input: { label: "abba", value: { s: "abba", k: 2 } } },
    "Find the length of the longest stretch of neighbouring letters in which no letter repeats.",
    { ts: ["while (inWindow.has(s[right])) { // @changed", "if (inWindow.has(s[right])) { // @bad"], py: ["while s[right] in in_window:  # @changed", "if s[right] in in_window:  # @bad"] },
    "Dropping one letter from the left doesn't always remove the repeat: the copy can sit further in. The window must keep shrinking while the new letter is still inside, which takes a loop, not a single check.",
  ),
  bug(
    "binary-search",
    "halve",
    "pattern",
    { preset: "example" },
    "Find the position of the target in a sorted list, or −1 if it isn't there, by halving the range.",
    { ts: ["lo = mid + 1; // @lo", "lo = mid; // @bad"], py: ["lo = mid + 1  # @lo", "lo = mid  # @bad"] },
    "The middle was just checked and is too small, so the range must move past it. With lo = mid, once lo and mid are the same cell nothing changes, and the loop runs forever.",
  ),
];

/** Each bug's buggy run, by question id: a copy of the lesson's algorithm with the same change, recording a `bad` move on the changed line. */
export const bugAlgos: Record<string, Algo> = {
  "bug-arrays-big-o": arrays.stopsEarly as Algo,
  "bug-strings": strings.addsTwice as Algo,
  "bug-hashing": hashing.storesNeed as Algo,
  "bug-two-pointers": twoPointers.overlap as Algo,
  "bug-sliding-window": slidingWindow.shrinksOnce as Algo,
  "bug-binary-search": binarySearch.stuck as Algo,
};
