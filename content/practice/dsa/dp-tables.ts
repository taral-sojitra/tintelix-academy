import type { Question } from "@tintelix/schema";

export const dpTablesQuestions: Question[] = [
  {
    id: "dpt-ways-rule",
    lesson: "dsa-dp-tables",
    step: "problem",
    level: 1,
    type: "choice",
    prompt: "A robot moves only right or down. How many routes are there into a cell?",
    options: ["Ways above plus ways to the left", "The larger of ways above and left", "Ways above times ways to the left"],
    answer: 0,
    why: "Every route into a cell arrives from the cell above or the cell to its left, and those routes are all different.",
  },
  {
    id: "dpt-fill-order",
    lesson: "dsa-dp-tables",
    step: "pattern",
    level: 1,
    type: "order",
    prompt: "Counting the robot's routes with a table: put the steps in order.",
    items: ["Fill row 0 and column 0", "Fill each later row, left to right", "Read the answer in the bottom-right corner"],
    why: "Each cell reads the one above and the one to its left, so those must be filled first; the corner is the last cell.",
  },
  {
    id: "dpt-four-ways",
    lesson: "dsa-dp-tables",
    step: "breaks",
    level: 3,
    type: "choice",
    prompt: "Let the robot move in all four directions. Why can't the routes table be filled any more?",
    options: ["Cells would need each other, so no order works", "The table would need too many cells", "Rocks could no longer be counted"],
    answer: 0,
    why: "Cell (2, 0) would need (2, 1), which would need (2, 0) back. Moves that can loop need a breadth first search, not a table.",
  },
];
