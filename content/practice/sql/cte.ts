import type { Question } from "@tintelix/schema";

export const cteQuestions: Question[] = [
  {
    id: "cte-one-query",
    lesson: "sql-cte",
    step: "one-query",
    level: 1,
    type: "choice",
    prompt: "A query starts WITH spend AS (…). Later you run SELECT * FROM spend on its own. What happens?",
    options: ["An error: spend lived only in that query", "It reads the rows spend held before", "It runs spend's query again"],
    answer: 0,
    why: "A WITH step exists only inside the query it's written in. On its own, there's no table called spend.",
  },
  {
    id: "cte-order",
    lesson: "sql-cte",
    step: "steps-read-steps",
    level: 2,
    type: "order",
    prompt: "A query reads WITH monthly AS (…), best AS (…), then its main SELECT. Put what happens in order.",
    items: ["monthly counts each month's orders", "best finds the top count in monthly", "The main query joins monthly to best", "The busiest month comes back"],
    why: "Each step can read the steps before it, and the main query reads them all, so the work goes top to bottom.",
  },
  {
    id: "cte-spend-all",
    lesson: "sql-cte",
    step: "summarise-then-join",
    level: 2,
    type: "tradeoff",
    prompt: "You need every customer with their total spend, and 0 for those who never ordered. Which way?",
    options: [
      { text: "A step of totals, then LEFT JOIN customers to it", why: "Each customer meets at most one row, so nothing repeats, and coalesce gives the 5 who never ordered a 0." },
      { text: "A step of totals, then JOIN customers to it", why: "The inner join drops the 5 customers who never ordered." },
      { text: "LEFT JOIN to orders and order_items, then sum o.total", why: "The lines repeat each order's total, so the spends come out too big." },
    ],
    answer: 0,
  },
];
