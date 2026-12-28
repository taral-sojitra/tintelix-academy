import type { Question } from "@tintelix/schema";

export const orderByQuestions: Question[] = [
  {
    id: "ob-no-order",
    lesson: "sql-order-by",
    step: "no-promise",
    level: 1,
    type: "tradeoff",
    prompt: "A page lists products in the order the query returns them, and it looked right in testing. Should the query get an ORDER BY?",
    options: [
      { text: "Yes: without it the order can change", why: "Postgres returns rows in whatever order is quickest for it, and an update or a bigger table can change that." },
      { text: "No: rows come back in the order they were added", why: "That's how they happened to come back, not a promise; it can change without warning." },
      { text: "No: Postgres sorts by the primary key by default", why: "There's no default sort. Without ORDER BY, no order is promised at all." },
    ],
    answer: 0,
  },
  {
    id: "ob-nulls",
    lesson: "sql-order-by",
    step: "nulls-last",
    level: 2,
    type: "choice",
    prompt: "ORDER BY city sorts the customers A to Z. Where do the four with no city go?",
    options: ["Last", "First", "Wherever Postgres finds them"],
    answer: 0,
    why: "Going up, Postgres puts NULLs after every value; with DESC they come first.",
  },
  {
    id: "ob-tiebreak-order",
    lesson: "sql-order-by",
    step: "with-tiebreak",
    level: 2,
    type: "order",
    prompt: "The query sorts with ORDER BY price DESC, name. Put these products in the order it returns them.",
    items: ["Smart Watch, 5999", "Power Bank, 1299", "Table Lamp, 1299", "Notebook Pack, 249"],
    why: "Highest price first. The two at 1299 tie on price, so the name settles them: P before T.",
  },
];
