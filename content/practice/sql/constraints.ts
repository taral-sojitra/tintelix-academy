import type { Question } from "@tintelix/schema";

export const constraintsQuestions: Question[] = [
  {
    id: "con-where-rule",
    lesson: "sql-constraints",
    step: "rules",
    level: 2,
    type: "tradeoff",
    prompt: "A rule every row of a table must keep: where should it live?",
    options: [
      { text: "On the table itself", why: "Every write meets it, whoever makes it: the app, an import or a quick fix in a console." },
      { text: "Only in the app", why: "An import or a script skips the app's checks, and a bad row gets in." },
      { text: "In a nightly job that deletes bad rows", why: "Bad rows are live until the job runs, and can be used in the meantime." },
    ],
    answer: 0,
  },
  {
    id: "con-explicit-null",
    lesson: "sql-constraints",
    step: "explicit-null",
    level: 2,
    type: "choice",
    prompt: "active is NOT NULL DEFAULT true. An INSERT writes NULL for active on purpose. What happens?",
    options: ["Refused: a NULL you write isn't left out", "active becomes true, its DEFAULT, as usual", "active is stored as NULL"],
    answer: 0,
    why: "Writing NULL is giving a value, so DEFAULT doesn't step in, and NOT NULL refuses it. Leave the column out to get the default.",
  },
  {
    id: "con-rows-break",
    lesson: "sql-constraints",
    step: "rows-break-it",
    level: 2,
    type: "choice",
    prompt: "ALTER TABLE products ADD CHECK (stock > 0) is refused. Why?",
    options: ["A product already has 0 in stock", "CHECK can only be added in CREATE TABLE", "stock needs NOT NULL first"],
    answer: 0,
    why: "A rule added later must hold for every row already there, and the Spice Box is at 0.",
  },
];
