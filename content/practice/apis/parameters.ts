import type { Question } from "@tintelix/schema";

export const parametersQuestions: Question[] = [
  {
    id: "par-typo",
    lesson: "api-parameters",
    step: "typo-ignored",
    level: 2,
    type: "choice",
    prompt: "GET /v1/products?categry=Books sends back all 15 products. Why?",
    options: ["The shop ignores parameter names it doesn't know", "There are no Books, so the filter was dropped", "Query parameters only filter items, not lists"],
    answer: 0,
    why: "Like most APIs, the shop skips names it doesn't recognise, so a misspelt filter silently does nothing. No error says so.",
  },
  {
    id: "par-bad-sort",
    lesson: "api-parameters",
    step: "bad-value",
    level: 2,
    type: "choice",
    prompt: "What does GET /v1/products?sort=cost get, when sort is a parameter the shop knows?",
    options: ["400, naming the values sort takes", "200, with the products in id order", "404: there's no cost on products"],
    answer: 0,
    why: "A known parameter with a value it doesn't take is a mistake in the request, so 400. Only unknown names are ignored.",
  },
  {
    id: "par-ampersand",
    lesson: "api-parameters",
    step: "encode",
    level: 2,
    type: "choice",
    prompt: "A search term has an & in it, like R&D. How must the & be written in the query string?",
    options: ["As %26: a bare & starts a new parameter", "As it is: the shop reads the whole value", "As %20, like every other special character"],
    answer: 0,
    why: "& joins query parameters, so a bare one cuts the term in two. Write it as %26, just as a space is %20.",
  },
];
