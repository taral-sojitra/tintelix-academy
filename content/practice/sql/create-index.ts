import type { Question } from "@tintelix/schema";

export const createIndexQuestions: Question[] = [
  {
    id: "ci-full-scan",
    lesson: "sql-create-index",
    step: "full-scan",
    level: 1,
    type: "number",
    prompt: "page_views has 20,000 rows and no index on viewed_at. How many rows does WHERE viewed_at = '2026-04-08 00:00:01+00' read to find the one view at that second?",
    answer: 20000,
    unit: "rows",
    trap: 1,
    why: "With nothing sorted by viewed_at, Postgres can't jump to the value, so it reads every row, and keeps going after a match, as nothing tells it there's only one.",
  },
  {
    id: "ci-other-column",
    lesson: "sql-create-index",
    step: "other-column",
    level: 2,
    type: "choice",
    prompt: "page_views has an index on viewed_at. How does Postgres find the rows for WHERE page = '/cart'?",
    options: ["It reads every row again", "Through the viewed_at index anyway", "It builds an index on page first"],
    answer: 0,
    why: "The index is sorted by viewed_at, which says nothing about page, so the filter can't use it.",
  },
  {
    id: "ci-tiny",
    lesson: "sql-create-index",
    step: "tiny-table",
    level: 2,
    type: "choice",
    prompt: "products has 15 rows and an index on category. What does Postgres do for WHERE category = 'Books'?",
    options: ["Reads the whole table: one page is cheaper", "Uses the index, since one exists", "Refuses until the table is bigger"],
    answer: 0,
    why: "All 15 rows sit on one page, and reading it is cheaper than going through an index first, so the plan is a Seq Scan.",
  },
];
