import type { Question } from "@tintelix/schema";

export const appAndDatabaseQuestions: Question[] = [
  {
    id: "aad-typo",
    lesson: "sql-app-and-database",
    step: "typo",
    level: 1,
    type: "choice",
    prompt: "The app's query asks for nmae instead of name. What comes back?",
    options: ["An error naming the missing column", "The products, with a blank where nmae is", "An empty result, with no complaint"],
    answer: 0,
    why: "Postgres refuses the whole query and says there's no column called nmae. It never guesses, and it doesn't quietly send back nothing.",
  },
  {
    id: "aad-same-query",
    lesson: "sql-app-and-database",
    step: "new-product",
    level: 1,
    type: "choice",
    prompt: "A desk fan is added to the 15 products, and the app sends the very same product-page query as before. What does the page show?",
    options: ["16 products, the fan included", "15 products, as the query hasn't changed", "An error until the query is updated"],
    answer: 0,
    why: "A query is asked of the data as it is now, so the same SELECT brings back the new row too.",
  },
  {
    id: "aad-ask-less",
    lesson: "sql-app-and-database",
    step: "only-what-you-show",
    level: 2,
    type: "tradeoff",
    prompt: "A page lists the shop's books with their prices. Which query should it send?",
    options: [
      { text: "SELECT name, price FROM products WHERE category = 'Books'", why: "Two columns and three rows: only what the page shows comes back, and sooner." },
      { text: "SELECT * FROM products, then keep the books in the app", why: "Every column of all 15 products crosses to the app, which throws most of it away." },
      { text: "SELECT name, category, price FROM products, then filter in the app", why: "All 15 rows cross to the app, plus a column the page never shows, and the app has to pick out the books itself." },
    ],
    answer: 0,
  },
];
