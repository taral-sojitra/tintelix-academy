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
    id: "par-space",
    lesson: "api-parameters",
    step: "encode",
    level: 1,
    type: "choice",
    prompt: "How do you search product names for steel bottle, with the space?",
    options: ["?q=steel%20bottle", "?q=steel bottle", "?q=steel&bottle"],
    answer: 0,
    why: "A space ends the path in a request line, so write it as %20. An & would start a new parameter instead.",
  },
];
