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
    id: "rest-reuse-reply",
    lesson: "api-rest",
    step: "cacheable",
    level: 2,
    type: "tradeoff",
    prompt: "The app shows product 3 on every visit. How should it avoid downloading it again and again?",
    options: [
      { text: "Keep it and its ETag, and ask with If-None-Match", why: "Unchanged, the shop answers 304 with no body; changed, the new product comes back." },
      { text: "Keep the first reply and never ask again", why: "Prices change, and no-cache says check before reusing: the app would show stale prices." },
      { text: "Ask for the whole product fresh every time", why: "It works, but sends the full body on every visit, even when nothing has changed." },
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
