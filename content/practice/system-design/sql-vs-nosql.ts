import type { Question } from "@tintelix/schema";

export const sqlVsNosqlQuestions: Question[] = [
  {
    id: "sql-nosql-fits-documents",
    lesson: "sql-vs-nosql",
    step: "documents",
    level: 1,
    type: "choice",
    prompt: "Which of these fits a document database best?",
    options: ["An order you always read and write as one whole thing", "A product name that thousands of orders refer to", "Data you'll ask questions about that nobody has planned yet"],
    answer: 0,
    why: "A document holds the whole order, items and all, so showing it is 1 read with no join. Shared facts and unplanned questions are where tables win.",
  },
  {
    id: "sql-nosql-rename",
    lesson: "sql-vs-nosql",
    step: "rename",
    level: 2,
    type: "number",
    prompt: "A seller with 20,000 listings changes their display name. Every listing document embeds the name, and the database takes 2,000 writes a second. How many seconds of write capacity does the rename use?",
    answer: 10,
    unit: "s",
    trap: 1,
    why: "All 20,000 documents must be rewritten: 20,000 ÷ 2,000 = 10 s of writes, competing with real orders. In tables it would be 1 row, seen by every listing through the join.",
    model: { inputs: {}, output: "renameSec" },
  },
  {
    id: "sql-nosql-missing-currency",
    lesson: "sql-vs-nosql",
    step: "schema",
    level: 2,
    type: "tradeoff",
    prompt: "A new checkout path forgets the currency on 5% of orders. Where should that be caught?",
    options: [
      { text: "In the database: a NOT NULL column or schema validation", why: "The bad writes fail at once, so the bug shows up in testing instead of in the data." },
      { text: "In the revenue report, which adds up every order", why: "By then 500 orders a day have no currency, found weeks later when the report breaks." },
      { text: "In each service that writes orders, just before it saves one", why: "One path already forgot. A check in the store catches every path, including the next new one." },
    ],
    answer: 0,
  },
];
