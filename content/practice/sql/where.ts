import type { Question } from "@tintelix/schema";

export const whereQuestions: Question[] = [
  {
    id: "wh-unpicked",
    lesson: "sql-where",
    step: "test",
    level: 1,
    type: "choice",
    prompt: "Can WHERE test a column that the SELECT doesn't list?",
    options: ["Yes: WHERE runs before SELECT, on the whole row", "No: it only sees the columns you pick", "Only if you add the column with AS"],
    answer: 0,
    why: "WHERE runs after FROM and before SELECT, so every column of the row is there to test, picked or not.",
  },
  {
    id: "wh-in",
    lesson: "sql-where",
    step: "and-in",
    level: 2,
    type: "choice",
    prompt: "WHERE category IN ('Books', 'Fitness') keeps the same rows as which of these?",
    options: ["category = 'Books' OR category = 'Fitness'", "category = 'Books' AND category = 'Fitness'", "category BETWEEN 'Books' AND 'Fitness'"],
    answer: 0,
    why: "IN keeps a row that equals any item in the list. AND would need one category to be both at once, and BETWEEN on text is a range that lets Electronics in too.",
  },
  {
    id: "wh-filter-where",
    lesson: "sql-where",
    step: "in-stock",
    level: 2,
    type: "tradeoff",
    prompt: "The shop page shows only products in stock. Where should the filtering happen?",
    options: [
      { text: "In the query: WHERE stock > 0", why: "Rows WHERE drops never leave the database, so less is sent and the page gets only what it shows." },
      { text: "In the app, after fetching every product", why: "It works, but every out-of-stock row crosses to the app only to be thrown away." },
      { text: "In the page, by hiding products with no stock", why: "The hidden rows are still fetched and sent, and anyone reading the page's data can see them." },
    ],
    answer: 0,
  },
];
