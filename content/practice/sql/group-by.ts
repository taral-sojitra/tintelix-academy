import type { Question } from "@tintelix/schema";

export const groupByQuestions: Question[] = [
  {
    id: "gb-not-grouped",
    lesson: "sql-group-by",
    step: "not-grouped",
    level: 2,
    type: "choice",
    prompt: "SELECT status, customer_id, count(*) FROM orders GROUP BY status fails. What's one fix?",
    options: ["Add customer_id to the GROUP BY", "Add customer_id to the ORDER BY", "Wrap status in count()"],
    answer: 0,
    why: "A status bucket holds orders from many customers, so customer_id has no single value. Group by it too, sum or count it, or leave it out.",
  },
  {
    id: "gb-null-bucket",
    lesson: "sql-group-by",
    step: "null-bucket",
    level: 2,
    type: "choice",
    prompt: "GROUP BY city puts the customers into buckets. How do the four with no city come out?",
    options: ["As one row, with NULL as the city", "As four rows, one each", "Left out, as NULL matches nothing"],
    answer: 0,
    why: "WHERE never finds NULL equal to NULL, but GROUP BY puts every missing city in one bucket, so they come out as a single row.",
  },
  {
    id: "gb-where-first",
    lesson: "sql-group-by",
    step: "delivered-top",
    level: 2,
    type: "order",
    prompt: "A query finds the top 5 spenders on delivered orders. Put its steps in the order Postgres runs them.",
    items: ["WHERE keeps the delivered orders", "GROUP BY puts them in a bucket per customer", "sum folds each bucket into one row", "ORDER BY sorts by spend, and LIMIT keeps 5"],
    why: "WHERE drops rows before they reach a bucket, so only delivered orders count toward the spend. Sorting and cutting come last.",
  },
];
