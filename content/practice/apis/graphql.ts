import type { Question } from "@tintelix/schema";

export const graphqlQuestions: Question[] = [
  {
    id: "gql-typo",
    lesson: "api-graphql",
    step: "typo",
    level: 2,
    type: "choice",
    prompt: "A GraphQL query asks for nmae instead of name, alongside price. What comes back?",
    options: ["400, with errors and no data at all", "200, with price only: name is left out", "200, with name set to null and price filled in"],
    answer: 0,
    why: "The server checks the whole query against its schema before running it. An unknown field stops the request, and the error suggests name.",
  },
  {
    id: "gql-batching",
    lesson: "api-graphql",
    step: "dataloader",
    level: 2,
    type: "choice",
    prompt: "A query for 20 customers and their orders costs 21 database queries. What brings it down to 2?",
    options: ["Batching each level's lookups, as DataLoader does", "Caching the whole reply in the user's browser", "Sending it as 21 separate GraphQL requests"],
    answer: 0,
    why: "Collect the 20 customer ids, then fetch all their orders in one query. One query per level instead of one per object.",
  },
  {
    id: "gql-or-rest",
    lesson: "api-graphql",
    step: "what-it-costs",
    level: 2,
    type: "tradeoff",
    prompt: "A public product page is read by millions of visitors, and HTTP caches should serve most of them. How should it fetch the product?",
    options: [
      { text: "A REST GET, which caches can store under its URL", why: "Every visitor's request for product 3 is the same URL, so caches can answer it." },
      { text: "A GraphQL POST for exactly the fields shown", why: "Fewer bytes, but a POST to one /graphql URL passes every HTTP cache by." },
      { text: "One REST call for each field the page shows", why: "Many round trips for one page, each cached separately, for no gain." },
    ],
    answer: 0,
  },
];
