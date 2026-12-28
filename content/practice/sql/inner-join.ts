import type { Question } from "@tintelix/schema";

export const innerJoinQuestions: Question[] = [
  {
    id: "ij-ambiguous",
    lesson: "sql-inner-join",
    step: "ambiguous",
    level: 1,
    type: "choice",
    prompt: "SELECT id, name FROM orders o JOIN customers c ON c.id = o.customer_id fails. Why?",
    options: ["Both tables have an id, and Postgres won't guess", "name has to be written as customers.name", "JOIN needs the word INNER written before it"],
    answer: 0,
    why: "orders and customers each have a column called id, so a bare id is ambiguous. Write o.id or c.id.",
  },
  {
    id: "ij-where-both",
    lesson: "sql-inner-join",
    step: "mumbai",
    level: 1,
    type: "choice",
    prompt: "After FROM orders o JOIN customers c ON c.id = o.customer_id, which columns can WHERE test?",
    options: ["Columns from both tables", "Only columns from orders, the first table", "Only the columns named in SELECT"],
    answer: 0,
    why: "Each joined row carries both tables' columns, so WHERE can keep the orders of customers in one city.",
  },
  {
    id: "ij-wrong-on",
    lesson: "sql-inner-join",
    step: "wrong-on",
    level: 2,
    type: "choice",
    prompt: "A query joins orders to customers with ON c.id = o.id by mistake. What happens?",
    options: ["It runs, pairing orders with customers by number", "Postgres stops: those columns don't belong together", "It returns no rows at all"],
    answer: 0,
    why: "Postgres can't tell the condition is wrong: each order gets whichever customer shares its number. Join the foreign key to the key it points at: c.id = o.customer_id.",
  },
];
