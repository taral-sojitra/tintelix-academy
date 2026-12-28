import type { Question } from "@tintelix/schema";

export const stringsQuestions: Question[] = [
  {
    id: "str-palindrome-way",
    lesson: "dsa-strings",
    step: "compare",
    level: 2,
    type: "tradeoff",
    prompt: "You must check whether a long string is a palindrome quickly, using as little extra memory as you can. Which way?",
    options: [
      { text: "Two indices walking in from the ends", why: "Each letter meets its mirror once: O(n) time, half the comparisons, and O(1) space." },
      { text: "Copy it backwards, then compare", why: "Also O(n) time, but it spends n steps copying first and O(n) space on the copy." },
      { text: "Compare every letter with every other", why: "That's n² comparisons, when each letter only needs its mirror." },
    ],
    answer: 0,
  },
  {
    id: "str-what-indices-answer",
    lesson: "dsa-strings",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Two indices walk in from the ends of a word, comparing letters. Which question does that answer?",
    options: ["Does it read the same backwards?", "Do two words hold the same letters?", "How often does each letter appear?"],
    answer: 0,
    why: "Mirrored positions compare a string with itself backwards. Same letters in any order is a question about counts, not positions.",
  },
  {
    id: "str-lengths-first",
    lesson: "dsa-strings",
    step: "lengths",
    level: 1,
    type: "choice",
    prompt: "Before counting letters to see whether two words are anagrams, what one-line check comes first?",
    options: ["Whether their lengths are equal", "Whether their first letters match", "Whether each is a palindrome"],
    answer: 0,
    why: "Words of different lengths can't hold the same letters, so a length check answers \"a\" against \"ab\" before any counting.",
  },
];
