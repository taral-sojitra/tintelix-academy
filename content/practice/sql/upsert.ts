import type { Question } from "@tintelix/schema";

export const upsertQuestions: Question[] = [
  {
    id: "ups-do-nothing",
    lesson: "sql-upsert",
    step: "do-nothing",
    level: 1,
    type: "choice",
    prompt: "An INSERT with ON CONFLICT (email) DO NOTHING uses an email the shop already has. What happens?",
    options: ["Nothing is inserted, and no error", "The duplicate row goes in anyway", "Postgres stops with a duplicate key error"],
    answer: 0,
    why: "DO NOTHING says: if that email is taken, skip this row and carry on. No row goes in, and nothing complains.",
  },
  {
    id: "ups-excluded",
    lesson: "sql-upsert",
    step: "do-update",
    level: 2,
    type: "choice",
    prompt: "In ON CONFLICT (email) DO UPDATE SET city = EXCLUDED.city, what is EXCLUDED?",
    options: ["The row you tried to add", "The row that's already there", "The rows the WHERE left out"],
    answer: 0,
    why: "EXCLUDED is the row that clashed and wasn't inserted, so EXCLUDED.city is the new city.",
  },
  {
    id: "ups-no-key",
    lesson: "sql-upsert",
    step: "no-key",
    level: 2,
    type: "choice",
    prompt: "An INSERT into products with ON CONFLICT (name) DO NOTHING fails. Why?",
    options: ["Product names aren't unique, so nothing can clash", "ON CONFLICT only works on the customers table", "name must be listed last in the INSERT"],
    answer: 0,
    why: "Postgres spots a clash only on columns with a unique rule, and product names have none, so there's nothing for ON CONFLICT to watch.",
  },
];
