import type { Question } from "@tintelix/schema";

export const httpMethodsQuestions: Question[] = [
  {
    id: "hm-save-email",
    lesson: "api-http-methods",
    step: "put-forgets",
    level: 2,
    type: "tradeoff",
    prompt: "Ananya, customer 4, changes her email on a settings screen. Which request should its Save button send?",
    options: [
      { text: "PATCH with just the new email, as a merge patch", why: "A merge patch changes only the fields sent; her name and city stay as they were." },
      { text: "PUT with just the new email", why: "PUT wants the whole customer: without her name, the shop refuses it with 422. Even sent whole, anything left out is cleared." },
      { text: "POST to /v1/customers with her new email", why: "POST to the collection creates a new customer instead of changing Ananya." },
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
    options: ["It carries the search in a body, not a long URL", "It skips the database, so the search runs faster", "It's the only method that may send back a list"],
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
