import type { Question } from "@tintelix/schema";

export const restQuestions: Question[] = [
  {
    id: "rest-read-order",
    lesson: "api-rest",
    step: "verbs-in-paths",
    level: 1,
    type: "choice",
    prompt: "Which request reads order 7 from a REST API?",
    options: ["GET /v1/orders/7", "GET /v1/getOrder?id=7", "POST /v1/orders/read/7"],
    answer: 0,
    why: "In REST the path names the thing and the method says what to do. A verb in the path, like getOrder, is the remote procedure call style.",
  },
  {
    id: "rest-sign-in",
    lesson: "api-rest",
    step: "no-memory",
    level: 2,
    type: "tradeoff",
    prompt: "An app reads the staff sales report, then reads it again a minute later. How should it send its token?",
    options: [
      { text: "With every request it makes", why: "The server keeps nothing between requests, so each one has to say who's asking." },
      { text: "Once; the server remembers the session", why: "A REST server keeps no session: the second request, with no token, gets 401." },
      { text: "Only again after a request gets 401", why: "Every other request fails first and has to be sent twice. Send the token every time." },
    ],
    answer: 0,
  },
  {
    id: "rest-405-allow",
    lesson: "api-rest",
    step: "uniform",
    level: 2,
    type: "choice",
    prompt: "DELETE /v1/products/3 gets 405 Method Not Allowed. Where does the reply say which methods do work?",
    options: ["In its Allow header: GET, HEAD", "In the next link inside its body", "Nowhere: try each method in turn"],
    answer: 0,
    why: "DELETE means delete on every resource; products just can't be deleted here. A 405 says so the standard way, with Allow listing what works.",
  },
];
