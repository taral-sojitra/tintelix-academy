import type { Question } from "@tintelix/schema";

export const rankQuestions: Question[] = [
  {
    id: "rk-leaderboard",
    lesson: "sql-rank",
    step: "split",
    level: 2,
    type: "tradeoff",
    prompt: "A podium shows the best-selling products, and three tie for first. What should number them?",
    options: [
      { text: "rank or dense_rank", why: "Tied products share a place, so none is put below another for no reason." },
      { text: "row_number", why: "It gives tied rows different numbers in an order Postgres picks, which can change between runs." },
      { text: "count(*) OVER ()", why: "That's the same number on every row: how many products there are." },
    ],
    answer: 0,
  },
  {
    id: "rk-rank",
    lesson: "sql-rank",
    step: "rank",
    level: 2,
    type: "choice",
    prompt: "With rank(), three products tie for first. What place does the next product get?",
    options: ["4", "2", "1"],
    answer: 0,
    why: "rank lets the three share 1, then skips the places they used, so the next product is 4th.",
  },
  {
    id: "rk-top-three",
    lesson: "sql-rank",
    step: "top-three",
    level: 2,
    type: "number",
    prompt: "By dense_rank, three products share 1st place, two share 2nd and two share 3rd. How many rows does WHERE place <= 3 keep?",
    answer: 7,
    unit: "rows",
    trap: 3,
    why: "dense_rank never skips, so places 1, 2 and 3 hold every tied product: 3 + 2 + 2. With rank, the two on 12 would be 4th and the two on 11 6th, so only the three tied for first would stay.",
  },
];
