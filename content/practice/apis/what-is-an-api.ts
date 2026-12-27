import type { Question } from "@tintelix/schema";

export const whatIsAnApiQuestions: Question[] = [
  {
    id: "wia-staff-table",
    lesson: "api-what-is-an-api",
    step: "not-offered",
    level: 1,
    type: "choice",
    prompt: "The shop's database has a staff table, but staff isn't on the API's list. What does GET /v1/staff get?",
    options: ["404: the API doesn't offer it", "200, with every member of staff", "An empty list, since staff are private"],
    answer: 0,
    why: "An app can ask only for what the API offers. The database behind it stays private, whatever tables it holds.",
  },
  {
    id: "wia-books-page",
    lesson: "api-what-is-an-api",
    step: "books",
    level: 2,
    type: "tradeoff",
    prompt: "A page in the shop's app shows only books. How should the app get them?",
    options: [
      { text: "Ask GET /v1/products?category=Books", why: "The API filters before it answers, so only the books come back: 3 products, not 15." },
      { text: "Ask for every product and keep the books in the app", why: "It works, but every visit downloads products the page throws away." },
      { text: "Read the products table from the database directly", why: "The app never sees the database: it asks the API, which keeps the inside private." },
    ],
    answer: 0,
  },
  {
    id: "wia-contract",
    lesson: "api-what-is-an-api",
    step: "the-contract",
    level: 2,
    type: "choice",
    prompt: "The shop moves to a new database and rewrites its server. What has to stay the same for every app to keep working?",
    options: ["The same requests get the same kind of reply", "The database's tables and their column names", "The language the server's code is written in"],
    answer: 0,
    why: "The API's list is the promise apps are written against. Everything behind it can change, as long as the requests and replies don't.",
  },
];
