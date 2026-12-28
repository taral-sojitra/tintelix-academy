import type { Question } from "@tintelix/schema";

export const deleteQuestions: Question[] = [
  {
    id: "del-pointed",
    lesson: "sql-delete",
    step: "still-pointed-at",
    level: 2,
    type: "choice",
    prompt: "DELETE FROM customers WHERE id = 1 fails, as Aarav Shah has orders. Why?",
    options: ["His orders point at him, and would point at nothing", "Customer 1 can never be deleted", "DELETE needs RETURNING to know what to remove"],
    answer: 0,
    why: "Each order's customer_id points at his row. Deleting him would leave them pointing at nothing, so Postgres refuses.",
  },
  {
    id: "del-no-where",
    lesson: "sql-delete",
    step: "no-where",
    level: 1,
    type: "choice",
    prompt: "DELETE FROM order_items runs with no WHERE. What's left?",
    options: ["The table, with no rows in it", "No table: it's dropped", "Only the lines of open orders"],
    answer: 0,
    why: "Without WHERE, DELETE removes every row, but the table itself stays, empty.",
  },
  {
    id: "del-gone",
    lesson: "sql-delete",
    step: "gone",
    level: 2,
    type: "choice",
    prompt: "There are 150 order lines. A data-change step deletes order 1's four lines and keeps the change. What does count(*) on order_items give after it?",
    options: ["146", "150", "4"],
    answer: 0,
    why: "The step keeps its DELETE, so the four lines stay gone: 150 − 4 = 146.",
  },
];
