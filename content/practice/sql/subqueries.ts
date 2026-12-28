import type { Question } from "@tintelix/schema";

export const subqueriesQuestions: Question[] = [
  {
    id: "sq-order",
    lesson: "sql-subqueries",
    step: "beside-each-row",
    level: 1,
    type: "order",
    prompt: "Put what happens with SELECT id, total, total - (SELECT round(avg(total)) FROM orders) AS above … ORDER BY above DESC LIMIT 5 in order.",
    items: ["The inner query works out the average, once", "That one value stands where the brackets were", "Each order's total minus it becomes above", "The rows are sorted by above and cut to 5"],
    why: "The inner query runs first and hands its one value to the outer query, which works out above for every row, then sorts and cuts.",
  },
  {
    id: "sq-one-value",
    lesson: "sql-subqueries",
    step: "one-value",
    level: 2,
    type: "choice",
    prompt: "WHERE total > (SELECT total FROM orders WHERE customer_id = 3) fails, as customer 3 has 7 orders. What's one fix?",
    options: ["Use max(total) in the inner query", "Add a LIMIT to the outer query", "Put the outer query in brackets too"],
    answer: 0,
    why: "Where one value goes, one row must come back. max or avg folds the 7 totals into one; IN would take a list instead.",
  },
  {
    id: "sq-from",
    lesson: "sql-subqueries",
    step: "from-table",
    level: 2,
    type: "choice",
    prompt: "SELECT round(avg(spent)) FROM (SELECT customer_id, sum(total) AS spent FROM orders GROUP BY customer_id) AS s averages what?",
    options: ["Each customer's total spend", "Every order's total", "Each customer's average order"],
    answer: 0,
    why: "The inner query makes one row per customer with their spend, and the outer avg averages those totals, not the orders.",
  },
];
