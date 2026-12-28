import type { Question } from "@tintelix/schema";

export const choosingKeysQuestions: Question[] = [
  {
    id: "ck-email-key",
    lesson: "sql-choosing-keys",
    step: "email-as-key",
    level: 2,
    type: "choice",
    prompt: "A newsletter table keys its rows by email, with a plain REFERENCES (no cascade) to customers.email. Aarav changes his email. What happens?",
    options: ["Refused: a newsletter row still points at the old one", "It changes, and the newsletter row follows", "The newsletter row is deleted"],
    answer: 0,
    why: "A natural key means something, and things that mean something change. Every row pointing at the old email stands in the way.",
  },
  {
    id: "ck-id",
    lesson: "sql-choosing-keys",
    step: "uuid",
    level: 2,
    type: "tradeoff",
    prompt: "Order ids show in links like /orders/61, and people shouldn't be able to guess other orders. Which id?",
    options: [
      { text: "A UUID from gen_random_uuid()", why: "There's no next one to guess. It costs 16 bytes, and random values land all over the index." },
      { text: "serial, the way the shop does it now", why: "Anyone who sees 61 can try 60." },
      { text: "The order's date and total together", why: "Totals and dates repeat and can change, so they can't name one order." },
    ],
    answer: 0,
  },
  {
    id: "ck-pair",
    lesson: "sql-choosing-keys",
    step: "pair-key",
    level: 2,
    type: "choice",
    prompt: "order_items has no id; its primary key is (order_id, product_id). What does that allow?",
    options: ["Either id repeating, but never the same pair", "Each order holding just one product", "Each product in just one order"],
    answer: 0,
    why: "An order holds many products and a product is in many orders, so each column repeats; the pair is what's unique.",
  },
];
