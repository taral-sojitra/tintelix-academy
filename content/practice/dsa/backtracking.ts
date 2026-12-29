import type { Question } from "@tintelix/schema";

export const backtrackingQuestions: Question[] = [
  {
    id: "bt-fewer-squares",
    lesson: "dsa-backtracking",
    step: "compare",
    level: 2,
    type: "choice",
    prompt: "Placing 5 queens on a 5 × 5 board so none attack another: checking every board takes 359 boards, while backtracking tries 15 squares. Where does the saving come from?",
    options: ["An attacked square is skipped before anything is built on it", "Backtracking checks the boards in a luckier order", "It only places queens on the board's edges"],
    answer: 0,
    why: "Each queen is checked the moment it's placed, so an attacked square is skipped at once and nothing is built on it. Checking every board places all 5 queens before looking for a clash.",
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
