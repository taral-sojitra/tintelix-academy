import type { Question } from "@tintelix/schema";

export const paginationQuestions: Question[] = [
  {
    id: "pg-growing-list",
    lesson: "api-pagination",
    step: "cursor-holds",
    level: 2,
    type: "tradeoff",
    prompt: "A newest-first list of customers keeps growing while someone pages through it. How should the app page?",
    options: [
      { text: "Follow the cursor in each reply's next", why: "The cursor means after this customer, so page two starts in the right place however many sign up." },
      { text: "Count through with offset=5, offset=10, and so on", why: "A new customer at the top shifts every place down one, so the next page repeats someone." },
      { text: "Ask for every customer in a single request", why: "Fine for 20; for thousands it's one huge, slow reply that's out of date by the time it lands." },
    ],
    answer: 0,
  },
  {
    id: "pg-cursor-sort",
    lesson: "api-pagination",
    step: "cursor-and-sort",
    level: 2,
    type: "choice",
    prompt: "A cursor came from a list sorted newest first. What happens if the next request sends it with sort=name?",
    options: ["400: a cursor only works with its own sort", "200: the page simply comes back by name", "200: the cursor is ignored, page one again"],
    answer: 0,
    why: "A cursor remembers the sort it was made for. With another sort there's no sensible next page, so the shop says so.",
  },
  {
    id: "pg-last-page",
    lesson: "api-pagination",
    step: "loop",
    level: 2,
    type: "number",
    prompt: "An app reads all 60 orders, 25 a page, following next each time. How many orders are on the last page?",
    answer: 10,
    unit: "orders",
    trap: 25,
    why: "Two full pages hold 50, so the third has the last 10, and its next is null: there's nothing more.",
  },
];
