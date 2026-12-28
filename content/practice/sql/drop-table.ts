import type { Question } from "@tintelix/schema";

export const dropTableQuestions: Question[] = [
  {
    id: "dt-depends",
    lesson: "sql-drop-table",
    step: "depends",
    level: 2,
    type: "choice",
    prompt: "coupons has 3 rows, an index, and a view, big_coupons, that reads from it. DROP TABLE coupons is refused. Why?",
    options: ["A view still reads from it", "It still has rows in it", "It still has an index"],
    answer: 0,
    why: "big_coupons reads from coupons; dropping the table would leave the view reading nothing, so Postgres says what's in the way.",
  },
  {
    id: "dt-if-exists",
    lesson: "sql-drop-table",
    step: "if-exists",
    level: 1,
    type: "choice",
    prompt: "A setup script runs DROP TABLE IF EXISTS promotions, and there's no promotions table. What happens?",
    options: ["Nothing, and the script carries on", "An error stops the script", "An empty promotions table is made"],
    answer: 0,
    why: "IF EXISTS drops the table if it's there and does nothing if it isn't, so the script can run twice.",
  },
  {
    id: "dt-backup",
    lesson: "sql-drop-table",
    step: "backup",
    level: 2,
    type: "tradeoff",
    prompt: "You must drop coupons, but someone may want its rows later. What do you do first?",
    options: [
      { text: "Copy it with CREATE TABLE … AS SELECT", why: "The rows are kept in a new table and can come back; DROP can't be undone." },
      { text: "Nothing: DROP can be undone afterwards", why: "Outside a transaction it can't: the rows are gone." },
      { text: "Drop it with CASCADE, which keeps a copy", why: "CASCADE also drops what depends on the table; it keeps nothing." },
    ],
    answer: 0,
  },
];
