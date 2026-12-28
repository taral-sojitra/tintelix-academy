import type { Question } from "@tintelix/schema";

export const setOperationsQuestions: Question[] = [
  {
    id: "so-except-swap",
    lesson: "sql-set-operations",
    step: "except",
    level: 2,
    type: "choice",
    prompt: "First-quarter customers EXCEPT second-quarter customers lists those who ordered in the first and not the second. What does second EXCEPT first list?",
    options: ["Those in the second, not the first", "The same customers as before", "Those who ordered in both quarters"],
    answer: 0,
    why: "EXCEPT keeps the first result's rows that the second lacks, so swapping the sides gives a different list. Those in both are INTERSECT.",
  },
  {
    id: "so-intersect",
    lesson: "sql-set-operations",
    step: "intersect",
    level: 2,
    type: "choice",
    prompt: "14 customers ordered in either quarter: 3 only in the first, and 5 only in the second. How many rows does INTERSECT of the two lists return?",
    options: ["6", "8", "14", "5"],
    answer: 0,
    why: "INTERSECT keeps the customers in both lists: the 14 in either, less the 3 and the 5 who ordered in only one quarter. 8 counts those who didn't, 14 is UNION, and 5 is the second list EXCEPT the first.",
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
