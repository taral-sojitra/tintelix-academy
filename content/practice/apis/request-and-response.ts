import type { Question } from "@tintelix/schema";

export const requestAndResponseQuestions: Question[] = [
  {
    id: "rr-request-parts",
    lesson: "api-request-and-response",
    step: "blank-line",
    level: 1,
    type: "order",
    prompt: "Put the parts of a request that creates a customer in order, from the top.",
    items: ["The request line: method, path and version", "Headers, one per line", "A blank line", "The JSON body"],
    why: "The blank line is how the receiver knows the headers are over. Without it, the body's first line reads as a broken header.",
  },
  {
    id: "rr-where-new",
    lesson: "api-request-and-response",
    step: "a-body-out",
    level: 2,
    type: "choice",
    prompt: "POST /v1/customers creates Asha and the shop answers 201 Created. Where does the reply say she now lives?",
    options: ["In its Location header: /v1/customers/21", "In the reply's status line, after 201", "Nowhere: list every customer to find her"],
    answer: 0,
    why: "A 201 comes with a Location header giving the new thing's path, so the app can read it back straight away.",
  },
  {
    id: "rr-one-each",
    lesson: "api-request-and-response",
    step: "one-each",
    level: 2,
    type: "choice",
    prompt: "Three requests go out in turn: product 3, product 99 (which doesn't exist), then product 5. What comes back?",
    options: ["Three replies: 200, then 404, then 200", "One 404 that covers all three requests", "Two replies: the failed one is skipped"],
    answer: 0,
    why: "Every request gets exactly one reply, in order, even when it fails. The 404 is the second request's own.",
  },
];
