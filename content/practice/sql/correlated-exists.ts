import type { Question } from "@tintelix/schema";

export const correlatedExistsQuestions: Question[] = [
  {
    id: "ce-count-zero",
    lesson: "sql-correlated-exists",
    step: "count-each",
    level: 2,
    type: "choice",
    prompt: "The subquery (SELECT count(*) FROM orders o WHERE o.customer_id = c.id) runs for a customer with no orders. What does it give?",
    options: ["0", "NULL", "Nothing: the customer's row drops"],
    answer: 0,
    why: "It runs again for each customer, and a count over no rows is 0, so the customer keeps their row with a 0.",
  },
  {
    id: "ce-exists-better",
    lesson: "sql-correlated-exists",
    step: "exists",
    level: 2,
    type: "tradeoff",
    prompt: "You need the customers who have at least one order. Which test fits best?",
    options: [
      { text: "EXISTS on their orders", why: "It only asks whether a matching row exists, and stops at the first one it finds." },
      { text: "A count of their orders, then > 0", why: "It works, but counts every order just to learn whether there's one." },
      { text: "A JOIN to orders, then DISTINCT", why: "It works, but makes a row per order first, then has to fold the repeats away." },
    ],
    answer: 0,
  },
  {
    id: "ce-not-in",
    lesson: "sql-correlated-exists",
    step: "not-in-null",
    level: 3,
    type: "choice",
    prompt: "WHERE id NOT IN (SELECT manager_id FROM staff) returns no rows, though four people manage nobody. Why?",
    options: ["The list holds a NULL, so NOT IN is never true", "NOT IN can't read the rows a subquery returns", "manager_id has to be called id to compare them"],
    answer: 0,
    why: "The founder's manager_id is NULL, and any id might equal that unknown, so id NOT IN the list is never true. NOT EXISTS isn't fooled.",
  },
];
