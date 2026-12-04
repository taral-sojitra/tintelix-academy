import type { PatternCard } from "@tintelix/schema";

/** The input-size table on /dsa/patterns (HLD, DSA section): how big n is tells you how fast the answer must be. */
export const INPUT_SIZES: { n: string; speed: string; fits: string }[] = [
  { n: "Up to 12", speed: "n!", fits: "Trying every order, backtracking" },
  { n: "Up to 20–25", speed: "2ⁿ", fits: "Subsets, backtracking" },
  { n: "Up to 500", speed: "n³", fits: "Three nested loops, some DP tables" },
  { n: "Up to 5,000", speed: "n²", fits: "Every pair, most DP tables" },
  { n: "Up to 1,000,000", speed: "n log n or n", fits: "Sorting, heaps, two pointers, hashing" },
  { n: "Larger", speed: "log n or 1", fits: "Binary search, a formula" },
];

/** The one card no lesson teaches: bit manipulation, for Counting Bits (the 50th of the Tintelix 50). */
export const BITS_CARD: PatternCard = {
  signal: "Counting 1 bits, a number that appears once among pairs, subsets written as masks, powers of two",
  reachFor: "Bit tricks: x & (x − 1) clears the lowest 1 bit, x ^ x is 0, and i >> 1 is i halved",
  askYourself: "Can the answer for i reuse the answer for i >> 1, or for i & (i − 1)?",
  whyItWorks: "bits[i] = bits[i >> 1] + (i & 1): each count reuses one smaller number's, so all of 0 to n take O(n)",
  trap: "In JavaScript, bit operators work on 32-bit signed numbers: use >>> for an unsigned shift",
};
