import type { Question } from "@tintelix/schema";

export const liveSchemaQuestions: Question[] = [
  {
    id: "ls-order",
    lesson: "sql-live-schema",
    step: "require",
    level: 2,
    type: "order",
    prompt: "A busy orders table needs a required item_count. Put the steps in order.",
    items: ["Add item_count, empty", "Change the app to set it on new orders", "Fill the old orders in small batches", "SET NOT NULL"],
    why: "The empty column is quick to add. The app can only set item_count once the column exists, and must do so before the batches, or new orders arrive empty while they run. Then the batches fill the rest, and only then can it be required.",
  },
  {
    id: "ls-until-zero",
    lesson: "sql-live-schema",
    step: "until-zero",
    level: 1,
    type: "choice",
    prompt: "The app keeps sending the fill-a-batch UPDATE. How does it know every order is done?",
    options: ["A batch changes 0 rows", "It counts to 60 itself", "Postgres sends a done message"],
    answer: 0,
    why: "Each batch picks only orders still empty, so when one changes nothing, none are left.",
  },
  {
    id: "ls-concurrently",
    lesson: "sql-live-schema",
    step: "concurrently",
    level: 2,
    type: "tradeoff",
    prompt: "A busy products table needs an index, and stock updates can't stop while it's built. Which do you run?",
    options: [
      { text: "CREATE INDEX CONCURRENTLY, sent on its own", why: "Writes carry on while it builds; it's slower, and can't run inside a transaction." },
      { text: "Plain CREATE INDEX", why: "Reads go on, but every INSERT, UPDATE and DELETE waits until it's built." },
      { text: "CREATE INDEX CONCURRENTLY inside BEGIN … COMMIT", why: "Postgres refuses CONCURRENTLY inside a transaction block." },
    ],
    answer: 0,
  },
];
