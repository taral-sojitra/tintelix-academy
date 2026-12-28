import type { Question } from "@tintelix/schema";

export const nPlusOneQuestions: Question[] = [
  {
    id: "n1-join",
    lesson: "sql-n-plus-one",
    step: "one-join",
    level: 1,
    type: "choice",
    prompt: "The orders page asked for 60 orders, then for each one's customer. Rewritten as one JOIN, how many requests does it send?",
    options: ["1", "2", "61"],
    answer: 0,
    why: "The JOIN matches every order with its customer in one query, so the page makes one trip to the database.",
  },
  {
    id: "n1-join-drops",
    lesson: "sql-n-plus-one",
    step: "join-drops",
    level: 2,
    type: "choice",
    prompt: "A customers page with order counts moved from a loop to one JOIN, and the 5 customers who never ordered vanished. Why?",
    options: ["An inner join drops rows with no match", "count(*) skips customers who have 0", "GROUP BY folds them into one row"],
    answer: 0,
    why: "The loop asked about every customer; an inner join keeps only customers with a matching order.",
  },
  {
    id: "n1-any",
    lesson: "sql-n-plus-one",
    step: "any",
    level: 2,
    type: "tradeoff",
    prompt: "An ORM has loaded a page of orders and now needs just their customers. Which is the best way to get them?",
    options: [
      { text: "One query for all of them, with id = ANY($1)", why: "Two requests in all, however many orders, and the app matches them up." },
      { text: "One query per order, with a cache", why: "Still a request per order the first time, and a cache can go stale." },
      { text: "Load every customer in the shop each time", why: "Two requests, but it reads customers the page never shows, and grows with the shop." },
    ],
    answer: 0,
  },
];
