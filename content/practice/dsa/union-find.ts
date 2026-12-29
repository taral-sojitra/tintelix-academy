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
    prompt: "Union-find drops both tricks: for cable a-b it always puts a's root under b's. The cables are 0-1, 0-2, 0-3 and so on. What goes wrong?",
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
    prompt: "Cables arrive one at a time, and you want the first one that closes a loop. What does union-find check for each cable?",
    options: ["Whether its two ends already lead up to the same root", "Whether one end is already the other's parent", "Whether either end has been joined before"],
    answer: 0,
    why: "Ends with the same root are already in one group, so the cable is spare. One end can sit far below the other, so checking parents misses it, and an end joined before may be in another group.",
  },
];
