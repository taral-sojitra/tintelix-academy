import type { Question } from "@tintelix/schema";

export const backtrackingQuestions: Question[] = [
  {
    id: "bt-fewer-squares",
    lesson: "dsa-backtracking",
    step: "compare",
    level: 2,
    type: "choice",
    prompt: "For 5 queens, checking every board takes 359 boards, while backtracking tries 15 squares. Where does the saving come from?",
    options: ["A dead end is abandoned before anything is built on it", "Backtracking checks the boards in a luckier order", "It only places queens on the board's edges"],
    answer: 0,
    why: "The moment a row has no safe square, the queen above is moved on, so no board is ever finished on top of a doomed start.",
  },
  {
    id: "bt-still-exponential",
    lesson: "dsa-backtracking",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Backtracking prunes dead ends. What happens to its worst case?",
    options: ["It stays exponential", "It drops to O(n²)", "It drops to O(n log n)"],
    answer: 0,
    why: "Pruning cuts away dead ends but doesn't change the shape: with no answer, it still has to try every square left.",
  },
  {
    id: "bt-moves",
    lesson: "dsa-backtracking",
    step: "spot",
    level: 1,
    type: "order",
    prompt: "Put backtracking's moves for one choice in order.",
    items: ["Choose: add it to the answer so far", "Explore every choice that follows", "Undo it, then try the next choice"],
    why: "Choose, explore, undo: undoing after exploring is what lets one partial answer serve every branch.",
  },
];
