import type { Question } from "@tintelix/schema";

export const findQuestions: Question[] = [
  {
    id: "find-type-self",
    lesson: "linux-find",
    step: "by-type",
    level: 1,
    type: "choice",
    prompt: "find ~/shop -type d lists folders. Is ~/shop itself on the list?",
    options: ["Yes: find tests the folder it starts from", "No, find starts testing one level down, inside it", "Yes, but last, after the folders inside it"],
    answer: 0,
    why: "find tests the folder it starts from first, then walks down: /home/dev/shop, then data and scripts.",
  },
  {
    id: "find-unquoted",
    lesson: "linux-find",
    step: "unquoted",
    level: 2,
    type: "choice",
    prompt: "In ~/shop/data, which holds three CSVs, find . -name *.csv fails. Why?",
    options: ["The shell turns *.csv into the three names first", "find can't search the folder you're standing in", "-name only works after -type f on the same line"],
    answer: 0,
    why: "The shell expands the star before find starts, so find gets three names after -name and stops at the second. Quoted, '*.csv' reaches find as a pattern.",
  },
  {
    id: "find-exec-order",
    lesson: "linux-find",
    step: "exec",
    level: 2,
    type: "order",
    prompt: "Put what happens in find ~/shop -name '*.csv' -exec wc -l {} + in order.",
    items: ["find walks down through every folder under ~/shop", "It keeps the paths whose names end in .csv", "With +, it hands them all to one wc -l", "wc prints each file's line count, then a total"],
    why: "find walks and tests first; {} stands for the kept paths, and + passes them to a single wc, which adds the total line.",
  },
];
