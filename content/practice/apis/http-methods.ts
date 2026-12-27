import type { Question } from "@tintelix/schema";

export const httpMethodsQuestions: Question[] = [
  {
    id: "hm-just-the-city",
    lesson: "api-http-methods",
    step: "put-forgets",
    level: 2,
    type: "tradeoff",
    prompt: "Arjun, customer 7, has moved to Mumbai. Which request changes his city and nothing else?",
    options: [
      { text: "PATCH with {\"city\": \"Mumbai\"} as a merge patch", why: "A merge patch changes only the fields sent; his name and email stay as they were." },
      { text: "PUT with {\"city\": \"Mumbai\"}", why: "PUT replaces the whole customer, so every field not sent is cleared." },
      { text: "POST to /v1/customers with his new city", why: "POST to the collection creates a new customer instead of changing Arjun." },
    ],
    answer: 0,
  },
  {
    id: "hm-query-why",
    lesson: "api-http-methods",
    step: "query-searches",
    level: 2,
    type: "choice",
    prompt: "Why send a search with many filters as QUERY rather than GET?",
    options: ["It carries the search in a body, and changes nothing", "It skips the database, so the search runs faster", "It's the only method that may send back a list"],
    answer: 0,
    why: "A long search gets unwieldy in a URL. QUERY puts it in the body and, like GET, is safe: it reads without changing anything.",
  },
  {
    id: "hm-retry-twice",
    lesson: "api-http-methods",
    step: "safe-to-repeat",
    level: 2,
    type: "choice",
    prompt: "A request times out and the app sends it again. Which method could leave the shop with two of something?",
    options: ["POST", "PUT", "DELETE"],
    answer: 0,
    why: "PUT and DELETE are idempotent: twice leaves the shop as once. POST isn't, so a retried POST can create twice.",
  },
];
