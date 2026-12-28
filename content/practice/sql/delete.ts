import type { Question } from "@tintelix/schema";

export const deleteQuestions: Question[] = [
  {
    id: "del-pointed",
    lesson: "sql-delete",
    step: "still-pointed-at",
    level: 2,
    type: "choice",
    prompt: "DELETE FROM customers WHERE id = 12 (Tara Fernandes) worked, but WHERE id = 1 (Aarav Shah) fails. Why?",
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
    options: ["The table, with no rows in it", "No table: the table itself is gone", "Only the lines of open orders"],
    answer: 0,
    why: "Without WHERE, DELETE removes every row, but the table itself stays, empty.",
  },
  {
    id: "del-gone",
    lesson: "sql-delete",
    step: "gone",
    level: 2,
    type: "choice",
    prompt: "Order 1's lines are gone. DELETE FROM order_items WHERE order_id = 1 runs again. What happens?",
    options: ["It removes nothing, with no error", "An error: those rows are already gone", "It deletes 4 other lines"],
    answer: 0,
    why: "DELETE removes the rows its WHERE matches. None match now, so it removes 0 rows, and that isn't an error.",
  },
];
