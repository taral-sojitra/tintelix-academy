import type { Question } from "@tintelix/schema";

export const twoUsersQuestions: Question[] = [
  {
    id: "tu-race",
    lesson: "sql-two-users",
    step: "race",
    level: 1,
    type: "choice",
    prompt: "Two checkouts each read a product's stock and write it back. Why can that go wrong?",
    options: ["Each read can be stale by the time it writes", "Postgres only runs one query at a time", "The stock column has no index"],
    answer: 0,
    why: "Between one checkout's read and its write, the other can change the stock, so what it writes is based on an old number.",
  },
  {
    id: "tu-lost-update",
    lesson: "sql-two-users",
    step: "lost-update",
    level: 2,
    type: "order",
    prompt: "One lamp is left and two checkouts buy it. Put the steps of the lost update in order.",
    items: ["Both checkouts read stock 1", "Each works out 0 in the app", "The first writes 0 back", "The second writes 0 too, repeating it"],
    why: "The second write is based on a read from before the first write, so both sales go through and the stock drops by only one.",
  },
  {
    id: "tu-returning",
    lesson: "sql-two-users",
    step: "returning",
    level: 2,
    type: "choice",
    prompt: "A sale's UPDATE takes one off the stock only where stock > 0, with RETURNING stock, and no row comes back. What does that tell the app?",
    options: ["Sold out: no row had stock above 0", "The sale went through, leaving 0", "The UPDATE failed with an error"],
    answer: 0,
    why: "A row back means the sale happened, with the new stock; no row means the WHERE found nothing to sell. No second query is needed.",
  },
];
