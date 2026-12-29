import type { Question } from "@tintelix/schema";

export const dpTablesQuestions: Question[] = [
  {
    id: "dpt-fill-order",
    lesson: "dsa-dp-tables",
    step: "pattern",
    level: 1,
    type: "order",
    prompt: "A robot moves only right or down. Counting its routes with a table: put the steps in order.",
    items: ["Fill row 0 and column 0", "Fill each later row, left to right", "Read the answer in the bottom-right corner"],
    why: "Each cell reads the one above and the one to its left, so those must be filled first; the corner is the last cell.",
  },
  {
    id: "dpt-four-ways",
    lesson: "dsa-dp-tables",
    step: "breaks",
    level: 3,
    type: "choice",
    prompt: "A robot that moves only right or down has a routes table. Let it move in all four directions: why can't the table be filled any more?",
    options: ["Cells would need each other, so no order works", "The table would need too many cells", "Rocks could no longer be counted"],
    answer: 0,
    why: "Cell (2, 0) would need (2, 1), which would need (2, 0) back, so no fill order exists. Moves that can loop need a graph search, not a table.",
  },
  {
    id: "dpt-empty-prefix",
    lesson: "dsa-dp-tables",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "An edit distance table puts one word down the side and the other across the top. What do row 0 and column 0 stand for?",
    options: ["Empty prefixes, with no letters yet", "Each word's first letter", "Each word's length"],
    answer: 0,
    why: "Cell (i, j) covers the first i and j letters, so row and column 0 are the empty start, and cell (i, j) compares letters i − 1 and j − 1.",
  },
];
