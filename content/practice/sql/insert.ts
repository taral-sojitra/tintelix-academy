import type { Question } from "@tintelix/schema";

export const insertQuestions: Question[] = [
  {
    id: "ins-missing",
    lesson: "sql-insert",
    step: "missing-column",
    level: 1,
    type: "choice",
    prompt: "category is NOT NULL, and an INSERT into products leaves it out. What happens?",
    options: ["Postgres refuses the whole row", "The row goes in with category NULL", "Postgres skips the row and carries on, with no error"],
    answer: 0,
    why: "A column left out gets its default, NULL here, and NOT NULL forbids that, so the row is turned away with an error.",
  },
  {
    id: "ins-select-rows",
    lesson: "sql-insert",
    step: "insert-select",
    level: 2,
    type: "number",
    prompt: "The shop sells 3 books among its products. How many rows does INSERT INTO order_items (…) SELECT 26, id, 2, price FROM products WHERE category = 'Books' add?",
    answer: 3,
    unit: "rows",
    trap: 6,
    why: "With SELECT in place of VALUES, every row the SELECT returns becomes a new row: one line for each book. The 2 is each line's quantity, not a count of rows.",
  },
  {
    id: "ins-new-id",
    lesson: "sql-insert",
    step: "sign-up",
    level: 2,
    type: "tradeoff",
    prompt: "After a sign-up INSERT, the welcome page needs the new customer's id. How should the app get it?",
    options: [
      { text: "RETURNING id on the INSERT itself", why: "One trip: the new row comes back as if it were a SELECT." },
      { text: "A second query for the biggest id in customers", why: "Another trip, and if someone else signs up in between, the biggest id is theirs." },
      { text: "Work it out in the app as the last id plus 1", why: "Two sign-ups at once would pick the same number; Postgres hands out ids itself." },
    ],
    answer: 0,
  },
];
