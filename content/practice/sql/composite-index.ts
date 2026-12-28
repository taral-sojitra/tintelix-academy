import type { Question } from "@tintelix/schema";

export const compositeIndexQuestions: Question[] = [
  {
    id: "comp-cant-jump",
    lesson: "sql-composite-index",
    step: "phone-book",
    level: 2,
    type: "choice",
    prompt: "page_views has one index, on (customer_id, viewed_at). Which lookup can't jump straight to its rows?",
    options: ["One day's views, for every customer", "Customer 7's views", "Customer 7's views in March"],
    answer: 0,
    why: "Like a phone book sorted by surname then first name, it's sorted by customer first; one day's views are spread through every customer's stretch.",
  },
  {
    id: "comp-one-col",
    lesson: "sql-composite-index",
    step: "one-column-only",
    level: 2,
    type: "number",
    prompt: "page_views has an index on customer_id alone. Customer 7 has 1,000 views, 67 of them in March. How many rows does Postgres read for customer 7's views in March?",
    answer: 1000,
    unit: "rows",
    trap: 67,
    why: "The index finds all of customer 7's views, then the month is a filter that throws most away. An index on (customer_id, viewed_at) would read just the 67.",
  },
  {
    id: "comp-in-order",
    lesson: "sql-composite-index",
    step: "in-order",
    level: 3,
    type: "choice",
    prompt: "With an index on (customer_id, viewed_at), customer 7's latest 10 views come back with no Sort in the plan. Why?",
    options: ["Their views are already in time order in the index", "With LIMIT 10, Postgres never needs to sort at all", "Postgres sorts during the scan, for free"],
    answer: 0,
    why: "Within customer 7's stretch the index is sorted by viewed_at, so the latest 10 are read off it backward.",
  },
];
