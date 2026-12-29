import type { Question } from "@tintelix/schema";

export const hashingQuestions: Question[] = [
  {
    id: "hash-zero-seen",
    lesson: "dsa-hashing",
    step: "running",
    level: 3,
    type: "choice",
    prompt: "Counting runs that add up to k with a running sum in a map: why does the map start with 0 seen once?",
    options: ["So a run starting at the first number counts", "So the map is never empty when first asked", "Because a run can never add up to 0"],
    answer: 0,
    why: "A run that starts at the very beginning ends here when sum − k is 0, the running sum before any number. Seeding 0 counts it.",
  },
  {
    id: "hash-one-bucket",
    lesson: "dsa-hashing",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Every key leaves the same remainder, so all of them land in one bucket. What does a lookup cost now?",
    options: ["O(n): it checks every key there", "Still O(1): a hash is one step", "O(log n): the bucket is sorted"],
    answer: 0,
    why: "A lookup checks only its bucket, but that bucket now holds every key. O(1) is the average with well-spread keys, not a promise.",
  },
  {
    id: "hash-look-first",
    lesson: "dsa-hashing",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "Two Sum in one pass, target 6, and the first number is 3. Why ask the map for 6 − 3 before storing 3?",
    options: ["If 3 were stored first, it would pair with itself", "The map has no room until it's been asked", "Asking after storing would take longer"],
    answer: 0,
    why: "Stored first, 3 finds its own entry and uses one position twice. Asking first, the second 3 in 3, 3 still finds the first.",
  },
];
