import type { Question } from "@tintelix/schema";

export const normalizationQuestions: Question[] = [
  {
    id: "norm-drift",
    lesson: "sql-normalization",
    step: "drift",
    level: 1,
    type: "choice",
    prompt: "order_sheet holds Kabir's city on all 7 of his orders. He moves to Pune, and only his latest order's row is updated. What does the sheet say now?",
    options: ["Pune once and Mumbai six times", "Pune on every one of his seven rows", "Mumbai on all seven rows"],
    answer: 0,
    why: "Each order carries its own copy, so one write changes one copy. The sheet now says two things about one person.",
  },
  {
    id: "norm-price-paid",
    lesson: "sql-normalization",
    step: "price-paid",
    level: 2,
    type: "tradeoff",
    prompt: "order_items.unit_price looks like a copy of products.price. Should it go, to keep each fact in one place?",
    options: [
      { text: "No: it's what that order paid, a fact of its own", why: "When the earbuds go up to ₹2,999, old orders must still say they cost ₹2,499." },
      { text: "Yes: join to products.price instead", why: "Old orders would then show a price they never paid." },
      { text: "Keep it, but update it whenever products.price changes", why: "That rewrites history: past orders would claim the new price." },
    ],
    answer: 0,
  },
  {
    id: "norm-total",
    lesson: "sql-normalization",
    step: "orders-total",
    level: 2,
    type: "choice",
    prompt: "orders.total stores the sum of the order's lines on purpose, so lists don't add them up on every read. What does that copy commit you to?",
    options: ["Updating it with the lines, every time", "Nothing: Postgres keeps it right itself", "Never changing an order's lines"],
    answer: 0,
    why: "A copy made on purpose is yours to keep right: change a line, and the total changes with it, in the same transaction.",
  },
];
