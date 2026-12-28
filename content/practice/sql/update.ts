import type { Question } from "@tintelix/schema";

export const updateQuestions: Question[] = [
  {
    id: "upd-check-first",
    lesson: "sql-update",
    step: "no-where",
    level: 2,
    type: "tradeoff",
    prompt: "You're about to run an UPDATE on the live shop. What's the safest habit first?",
    options: [
      { text: "Run a SELECT with the same WHERE and count the rows", why: "It shows exactly which rows the UPDATE will reach, before anything changes." },
      { text: "Run the UPDATE, then check with a SELECT", why: "By then the rows have changed, and outside a transaction there's no undo." },
      { text: "Leave out WHERE, then fix what you didn't mean", why: "Every row changes, and putting them back means knowing what each one held." },
    ],
    answer: 0,
  },
  {
    id: "upd-computed",
    lesson: "sql-update",
    step: "computed",
    level: 1,
    type: "choice",
    prompt: "UPDATE products SET price = round(price * 0.9) WHERE category = 'Home'. What does each Home product's price become?",
    options: ["Its own price less 10%, rounded", "0.9 rupees", "The same new price for all four Home products"],
    answer: 0,
    why: "SET can use the row's current values, so each Home product's own price is cut by 10% and rounded to the rupee.",
  },
  {
    id: "upd-kept",
    lesson: "sql-update",
    step: "sold-two",
    level: 2,
    type: "choice",
    prompt: "The Yoga Mat had 90 in stock. A data-change step runs stock = stock - 2 for it and keeps the change. What do the steps after it see?",
    options: ["88, for every step after it", "88, for that step only", "90, as steps run on a copy"],
    answer: 0,
    why: "Query steps run on a copy, but a data-change step keeps its change, so every later step sees 88.",
  },
];
