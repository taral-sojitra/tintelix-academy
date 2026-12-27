import type { Question } from "@tintelix/schema";

export const statusCodesQuestions: Question[] = [
  {
    id: "sc-signed-in-no",
    lesson: "api-status-codes",
    step: "not-for-you",
    level: 2,
    type: "choice",
    prompt: "Kabir, signed in as a customer, asks for the staff sales report. What status comes back, and does signing in again help?",
    options: ["403: the shop knows him, and it's still no", "401: he should sign in again and retry", "404: the report doesn't exist for him"],
    answer: 0,
    why: "401 means the shop doesn't know who you are, and signing in fixes it. 403 means it knows exactly who you are and won't allow it.",
  },
  {
    id: "sc-after-409",
    lesson: "api-status-codes",
    step: "conflict",
    level: 2,
    type: "tradeoff",
    prompt: "Deleting customer 3 gets 409 Conflict, because he has orders. What should the app do?",
    options: [
      { text: "Read the detail and change what it asks for", why: "A 409 means the request clashes with the data. Sent again unchanged, it gets the same 409." },
      { text: "Wait a few seconds, then send it again", why: "Waiting suits a 5xx or 429. This 409 won't clear itself: the orders are still there." },
      { text: "Report it to the shop as a server bug", why: "The server is working. 4xx is the caller's turn: the request has to change." },
    ],
    answer: 0,
  },
  {
    id: "sc-503-turn",
    lesson: "api-status-codes",
    step: "server-side",
    level: 2,
    type: "choice",
    prompt: "A reply comes back 503 with Retry-After: 30, and the request is safe to repeat. What should the app do next?",
    options: ["Wait 30 seconds, then try again", "Fix the request, then resend it", "Nothing: the request went through"],
    answer: 0,
    why: "5xx is the server's turn: the request may be fine. 503 means overloaded or down, and Retry-After says when to come back.",
  },
];
