import type { Question } from "@tintelix/schema";

export const webhooksQuestions: Question[] = [
  {
    id: "wh-first-delivery",
    lesson: "api-webhooks",
    step: "delivery",
    level: 1,
    type: "order",
    prompt: "Put a webhook's setup and first delivery in order.",
    items: ["Register your URL and the events you want", "Keep the signing secret the shop sends back", "The event happens: a customer signs up", "The shop POSTs the signed event to your URL"],
    why: "You give the shop a URL once; after that the shop calls you when something happens, instead of you asking over and over.",
  },
  {
    id: "wh-check-signature",
    lesson: "api-webhooks",
    step: "verify",
    level: 2,
    type: "choice",
    prompt: "Why should a receiver check webhook-signature on every request to its URL?",
    options: ["Anyone can POST there; only the shop knows the secret", "It tells you how many more times the shop will retry it", "Without it the shop stops sending further events"],
    answer: 0,
    why: "The signature is an HMAC keyed by the secret only you and the shop hold. A forged request can't make one that matches.",
  },
  {
    id: "wh-slow-work",
    lesson: "api-webhooks",
    step: "fast-2xx",
    level: 2,
    type: "tradeoff",
    prompt: "Each event takes a receiver 20 seconds of work, and the shop stops waiting at 15. What should the receiver do?",
    options: [
      { text: "Store it, answer 2xx at once, work from a queue", why: "The shop gets its answer in time; skipping webhook-ids already handled makes any retry harmless." },
      { text: "Do the work first, then answer 200", why: "Every try times out, so the shop keeps resending it, and the work runs on every try." },
      { text: "Answer 500 until the work is finished", why: "The shop counts each 500 as a failure and keeps sending the same event again." },
    ],
    answer: 0,
  },
];
