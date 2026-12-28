import type { Question } from "@tintelix/schema";

export const apiIdempotencyQuestions: Question[] = [
  {
    id: "idem-safe-retry",
    lesson: "api-idempotency",
    step: "with-key",
    level: 2,
    type: "order",
    prompt: "Put a payment that's retried safely in order.",
    items: ["The app makes a key for this payment", "It sends the payment with the key", "The reply is lost on the way back", "It sends the same payment with the same key", "The shop sends back the first reply, with no second charge"],
    why: "The shop recognises the key and replays its first reply, marked Idempotent-Replayed. The key has to exist before the first try.",
  },
  {
    id: "idem-reused-key",
    lesson: "api-idempotency",
    step: "different-body",
    level: 2,
    type: "choice",
    prompt: "A key used to pay order 26 arrives a minute later with order 28's payment. Why does the shop refuse it, not replay order 26's reply?",
    options: ["It can't tell which payment the app meant", "The key expired the moment it was first used", "Each order may be paid only once a day"],
    answer: 0,
    why: "One key means one payment. The same key with a different body is a bug in the app, so the shop refuses with 422 and charges nothing.",
  },
  {
    id: "idem-when-to-make",
    lesson: "api-idempotency",
    step: "one-key-per-payment",
    level: 2,
    type: "tradeoff",
    prompt: "An app retries a payment whenever the reply is slow. When should it make the payment's Idempotency-Key?",
    options: [
      { text: "Once, before the first attempt, then reuse it", why: "Every attempt carries the same key, so however many arrive, the shop charges once." },
      { text: "Afresh each time it sends the payment", why: "Each attempt looks like a new payment to the shop, so a retry charges again." },
      { text: "Only when it sends a retry, not the first time", why: "The first attempt has no key, so the retry looks new and the card is charged twice." },
    ],
    answer: 0,
  },
];
