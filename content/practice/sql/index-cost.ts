import type { Question } from "@tintelix/schema";

export const indexCostQuestions: Question[] = [
  {
    id: "icost-every-column",
    lesson: "sql-index-cost",
    step: "second-copy",
    level: 2,
    type: "tradeoff",
    prompt: "Should you index every column of page_views, just in case?",
    options: [
      { text: "No: index what WHERE and JOIN actually use", why: "Each index slows every insert and takes space, and Postgres uses only the ones that match how you search." },
      { text: "Yes: Postgres picks the best one, at no cost", why: "Every insert has to update every index, so the unused ones cost on each write." },
      { text: "Yes, as indexes only take space, not time", why: "They take time too: each insert walks down into every index." },
    ],
    answer: 0,
  },
  {
    id: "icost-wrapped",
    lesson: "sql-index-cost",
    step: "wrapped",
    level: 2,
    type: "choice",
    prompt: "page_views has an index on viewed_at, yet WHERE viewed_at::date = '2026-03-01' reads all 20,000 rows. Why?",
    options: ["The cast hides the column from its index", "A date can't be looked up in an index", "The index only covers the newest rows"],
    answer: 0,
    why: "The index is sorted by viewed_at, not by viewed_at turned into a date, so Postgres casts every row instead. A range on the bare column uses it.",
  },
  {
    id: "icost-partial",
    lesson: "sql-index-cost",
    step: "partial",
    level: 2,
    type: "choice",
    prompt: "An index is made ON page_views (viewed_at) WHERE page = '/checkout'. What does it hold?",
    options: ["Only the checkout views, by time", "Every view, with checkout ones first", "Only the page column"],
    answer: 0,
    why: "A partial index holds just the rows its WHERE matches: a fraction of the size, and inserts of other pages don't touch it.",
  },
];
