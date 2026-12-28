import type { Question } from "@tintelix/schema";

export const windowBasicsQuestions: Question[] = [
  {
    id: "wb-beside",
    lesson: "sql-window-basics",
    step: "beside",
    level: 1,
    type: "choice",
    prompt: "With sum(total) OVER (PARTITION BY customer_id), what do customer 1's four orders show beside them?",
    options: ["The same number: all four orders added up", "A running total that grows order by order", "Each order's own total, repeated"],
    answer: 0,
    why: "The window is all of the customer's orders, so each of their rows gets the same total. An ORDER BY inside OVER would make it run instead.",
  },
  {
    id: "wb-filter-window",
    lesson: "sql-window-basics",
    step: "not-in-where",
    level: 2,
    type: "tradeoff",
    prompt: "You want the orders of customers who've spent over ₹30,000, and WHERE sum(total) OVER (PARTITION BY customer_id) > 30000 fails. What's the fix?",
    options: [
      { text: "Name it in a WITH step, then filter", why: "Windows are worked out after WHERE; once a step has named the result, the main query's WHERE can test it." },
      { text: "Use HAVING in place of WHERE", why: "HAVING tests groups, and it too runs before windows exist, so it fails as well." },
      { text: "Fold it with GROUP BY and sum", why: "That gives each customer's total but loses the orders, which you wanted to keep." },
    ],
    answer: 0,
  },
  {
    id: "wb-whole-table",
    lesson: "sql-window-basics",
    step: "whole-table",
    level: 2,
    type: "choice",
    prompt: "SELECT id, total, sum(total) OVER () FROM orders ORDER BY id LIMIT 3. What does the window column show?",
    options: ["The total of all 60 orders", "The total of the 3 rows kept", "Each order's own total"],
    answer: 0,
    why: "Empty brackets make one window of the whole result, and LIMIT runs after the window, so the sum still covers every order.",
  },
];
