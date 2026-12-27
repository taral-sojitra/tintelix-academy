import type { Question } from "@tintelix/schema";

export const openapiQuestions: Question[] = [
  {
    id: "oa-required-fields",
    lesson: "api-openapi",
    step: "schemas",
    level: 2,
    type: "choice",
    prompt: "Where in the shop's OpenAPI document do you find which fields a new customer must have?",
    options: ["components.schemas, in NewCustomer's required list", "paths, under the get entry for /v1/customers", "servers, beside the first server's url"],
    answer: 0,
    why: "Each body's shape is described once in components.schemas, with a required list; endpoints point at it.",
  },
  {
    id: "oa-missing-email",
    lesson: "api-openapi",
    step: "required-means-required",
    level: 2,
    type: "choice",
    prompt: "The document says a new customer needs a name and an email. What does a POST with only a name get?",
    options: ["422, naming email as the missing field", "201, with the email left empty", "400: the JSON can't be read"],
    answer: 0,
    why: "The body is valid JSON, so it isn't a 400. The shop checks it against the same description and refuses it.",
  },
  {
    id: "oa-one-file",
    lesson: "api-openapi",
    step: "docs-page",
    level: 2,
    type: "tradeoff",
    prompt: "How should a team keep its docs page, client code and request checks in step with each other?",
    options: [
      { text: "Build all three from one OpenAPI document", why: "They come from the same file, so they can't disagree." },
      { text: "Write each by hand, and review them together", why: "It works until someone forgets one: the docs say one thing while the server checks another." },
      { text: "Skip the docs; callers can read the server code", why: "Callers outside the team can't, and shouldn't have to, to make one request." },
    ],
    answer: 0,
  },
];
