import type { Question } from "@tintelix/schema";

export const unionFindQuestions: Question[] = [
  {
    id: "uf-relabel-cost",
    lesson: "dsa-union-find",
    step: "relabel",
    level: 1,
    type: "choice",
    prompt: "Groups are joined by relabelling everyone in one of them. What does each joining cable cost?",
    options: ["A check of all n computers", "One step: relabel just the two ends", "A walk up to the group's root"],
    answer: 0,
    why: "Finding everyone in a group means checking every computer, for every cable that joins two groups.",
  },
  {
    id: "uf-no-tricks",
    lesson: "dsa-union-find",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Union-find drops both tricks and always puts a's root under b's. Every cable goes to computer 0. What goes wrong?",
    options: ["Each find walks a long chain", "Groups can no longer be counted", "Loops are no longer spotted"],
    answer: 0,
    why: "Without small-under-big and path compression, the tree grows into a chain, and every find walks all of it.",
  },
  {
    id: "uf-same-root",
    lesson: "dsa-union-find",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "A new cable joins two computers that lead up to the same root. What does that mean?",
    options: ["They're already joined, so it closes a loop", "Their two groups merge into one", "One of them moves to the other's group"],
    answer: 0,
    why: "The same root means one group already: the cable is spare, and it's the edge that makes a cycle.",
  },
];
