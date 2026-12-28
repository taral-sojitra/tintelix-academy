import type { Question } from "@tintelix/schema";

export const otherJoinsQuestions: Question[] = [
  {
    id: "oj-right",
    lesson: "sql-other-joins",
    step: "right",
    level: 1,
    type: "choice",
    prompt: "orders o RIGHT JOIN customers c ON c.id = o.customer_id gives the same rows as which?",
    options: ["customers c LEFT JOIN orders o", "orders o LEFT JOIN customers c", "orders o JOIN customers c"],
    answer: 0,
    why: "RIGHT JOIN keeps its right table whole, which is LEFT JOIN with the tables swapped. Most people write the LEFT JOIN.",
  },
  {
    id: "oj-comma",
    lesson: "sql-other-joins",
    step: "comma",
    level: 2,
    type: "number",
    prompt: "There are 60 orders and 20 customers. What number does SELECT count(*) FROM orders, customers return, with no WHERE?",
    answer: 1200,
    unit: "rows",
    trap: 80,
    why: "A comma with nothing linking the tables is a CROSS JOIN: every order meets every customer, 60 × 20.",
  },
  {
    id: "oj-self",
    lesson: "sql-other-joins",
    step: "self",
    level: 2,
    type: "choice",
    prompt: "Each staff row's manager_id points at another staff row. To show each person beside their manager's name, what do you join staff to?",
    options: ["staff itself, under a second alias", "A separate table that lists the managers", "customers, through manager_id"],
    answer: 0,
    why: "The manager is another row of the same table, so join staff to staff: s for the person, m for the manager, ON m.id = s.manager_id.",
  },
];
