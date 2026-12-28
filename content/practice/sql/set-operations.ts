import type { Question } from "@tintelix/schema";

export const setOperationsQuestions: Question[] = [
  {
    id: "so-union",
    lesson: "sql-set-operations",
    step: "except",
    level: 1,
    type: "tradeoff",
    prompt: "You want each customer who ordered in either of the first two quarters, once. Which do you use?",
    options: [
      { text: "UNION", why: "It drops repeats, so a customer who ordered in both quarters, or twice, appears once." },
      { text: "UNION ALL", why: "It keeps a row per order, so customers who ordered more than once repeat." },
      { text: "INTERSECT", why: "That keeps only the customers who ordered in both quarters." },
    ],
    answer: 0,
  },
  {
    id: "so-intersect",
    lesson: "sql-set-operations",
    step: "intersect",
    level: 2,
    type: "number",
    prompt: "14 customers ordered in either quarter: 3 only in the first, and 5 only in the second. How many rows does INTERSECT of the two lists return?",
    answer: 6,
    unit: "rows",
    trap: 14,
    why: "INTERSECT keeps the customers in both lists: the 14 in either, less the 3 and the 5 who ordered in only one quarter.",
  },
  {
    id: "so-columns",
    lesson: "sql-set-operations",
    step: "columns",
    level: 1,
    type: "choice",
    prompt: "SELECT customer_id FROM orders UNION SELECT name, city FROM customers fails. Why?",
    options: ["The sides have different numbers of columns", "UNION can only combine rows of one table", "UNION needs an ORDER BY at the end of it"],
    answer: 0,
    why: "One side's rows go under the other's columns, so both must return the same number of columns, of matching types.",
  },
];
