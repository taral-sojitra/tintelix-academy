import type { Question } from "@tintelix/schema";

export const truncateQuestions: Question[] = [
  {
    id: "tr-fast",
    lesson: "sql-truncate",
    step: "empty",
    level: 1,
    type: "choice",
    prompt: "Why is TRUNCATE far faster than DELETE at emptying a big table?",
    options: ["It empties the table at once, not row by row", "It skips the table's rules", "It only marks rows to be deleted later"],
    answer: 0,
    why: "TRUNCATE removes every row at once instead of going through them one at a time, and keeps the table and its rules.",
  },
  {
    id: "tr-pointed",
    lesson: "sql-truncate",
    step: "pointed-at",
    level: 2,
    type: "choice",
    prompt: "TRUNCATE orders is refused. Why?",
    options: ["order_items points at orders", "orders has too many rows", "TRUNCATE needs a WHERE"],
    answer: 0,
    why: "Emptying orders alone would leave 150 order lines pointing at nothing, so Postgres refuses.",
  },
  {
    id: "tr-some-rows",
    lesson: "sql-truncate",
    step: "some-rows",
    level: 1,
    type: "choice",
    prompt: "You want to remove only Aarav's rows from carts and keep the rest. Which do you use?",
    options: ["DELETE with a WHERE", "TRUNCATE carts", "TRUNCATE with a WHERE"],
    answer: 0,
    why: "TRUNCATE takes no WHERE: it's all the rows or none. Only DELETE can pick rows.",
  },
];
