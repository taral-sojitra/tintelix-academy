import type { Question } from "@tintelix/schema";

export const bstQuestions: Question[] = [
  {
    id: "bst-insert-steps",
    lesson: "dsa-binary-search-trees",
    step: "insert",
    level: 1,
    type: "order",
    prompt: "Inserting 5 into a binary search tree: put the steps in order.",
    items: ["Compare 5 with the root, and go left or right", "Keep going down until there's no child that way", "Hang 5 there as a new leaf"],
    why: "Insert searches for the value and puts it where the search falls off the tree; nothing else moves, and inorder still reads sorted.",
  },
  {
    id: "bst-children-only",
    lesson: "dsa-binary-search-trees",
    step: "local",
    level: 2,
    type: "choice",
    prompt: "Every node in a tree is bigger than its left child and smaller than its right child. Is it a binary search tree?",
    options: ["Not necessarily: a deeper node can break it", "Yes, always: that's the whole rule", "Only if the tree is also balanced"],
    answer: 0,
    why: "The rule covers whole subtrees, not just children: a node can pass every parent and child check and still sit on the wrong side of a node higher up.",
  },
  {
    id: "bst-sorted-inserts",
    lesson: "dsa-binary-search-trees",
    step: "breaks",
    level: 2,
    type: "number",
    prompt: "1, 2, 3, 4, 5, 6 and 7 are inserted in that order into a plain binary search tree. How many steps does searching for 7 take?",
    answer: 7,
    unit: "steps",
    trap: 3,
    why: "Each value lands to the right of the last, so the tree is a chain 7 long, and the search walks all of it: no better than a list.",
  },
];
