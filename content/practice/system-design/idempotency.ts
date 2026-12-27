import type { Question } from "@tintelix/schema";

export const idempotencyQuestions: Question[] = [
  {
    id: "idempotency-key-lifetime",
    lesson: "idempotency",
    step: "recap",
    level: 2,
    type: "tradeoff",
    prompt: "The payment API saves each idempotency key with its result. How long should it keep them?",
    options: [
      { text: "As long as retries can still arrive: 24 hours here", why: "Any retry within that window gets the saved result back instead of a second charge. At 1,000 payments a second that's about 17 GB of keys." },
      { text: "Forever, so no retry can ever charge twice", why: "Storage grows without end for retries that will never come." },
      { text: "A few seconds, since retries come right away", why: "A retry that arrives minutes later, from a queue or a reconnecting phone, would charge the card again." },
    ],
    answer: 0,
  },
  {
    id: "idempotency-race",
    lesson: "idempotency",
    step: "race",
    level: 3,
    type: "choice",
    prompt: "A double tap sends two requests with the same idempotency key at the same moment. Each looks the key up, finds nothing, and charges the card. What's missing?",
    options: ["Claiming the key in one atomic step before charging", "Keeping each key for longer than 24 hours after the payment", "Giving each of the two requests its own key"],
    answer: 0,
    why: "Looking up and then saving leaves a gap both requests slip through. A unique insert or set-if-absent lets only one claim the key; the other gets 'already in progress'. The key belongs to the payment, so both requests must share it.",
  },
  {
    id: "idempotency-steps",
    lesson: "idempotency",
    step: "atomic-claim",
    level: 2,
    type: "order",
    prompt: "Put the API's handling of a payment with an idempotency key in order.",
    items: ["Claim the key in one atomic step", "Charge the card", "Save the result under the key", "Return the saved result to any retry with that key"],
    why: "Claiming first means a second request finds the key taken. Saving the result under it once the charge finishes lets later retries get the same answer without touching the card.",
  },
];
