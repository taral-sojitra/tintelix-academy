import type { Question } from "@tintelix/schema";

export const sagaQuestions: Question[] = [
  {
    id: "saga-undo-order",
    lesson: "ms-saga",
    step: "compensate",
    level: 1,
    type: "order",
    prompt: "A saga charges the card, then reserves the items, then books a courier, and the booking fails. Put every step in order, from the first.",
    items: ["Charge the card", "Reserve the items", "Booking a courier fails", "Release the items", "Refund the card"],
    why: "Each step commits in its own service. When a later one fails, the done steps are undone in reverse: release the items, then refund the card.",
  },
  {
    id: "saga-who-runs-it",
    lesson: "ms-saga",
    step: "orchestrator",
    level: 2,
    type: "tradeoff",
    prompt: "The order flow has grown to seven steps, and support keeps asking where a given order stands. How should the saga be run?",
    options: [
      { text: "An orchestrator that sends each command and records each step", why: "One query shows where any order is, and after a crash it carries on from the recorded step. A new step means changing it." },
      { text: "Choreography: each service reacts to the last one's event", why: "Easy to extend, but at seven steps the flow lives only in people's heads, and finding one order means tracing every event." },
      { text: "One database transaction across all seven services' databases", why: "No local transaction spans seven databases, and two-phase commit holds locks across services behind a coordinator." },
    ],
    answer: 0,
  },
  {
    id: "saga-refund-fails",
    lesson: "ms-saga",
    step: "compensation-fails",
    level: 2,
    type: "choice",
    prompt: "A saga's refund fails because the payment provider is down. What should happen to it?",
    options: ["Retry it with backoff, keyed by the saga id", "Charge the card again to even things out", "Mark the order done and move on"],
    answer: 0,
    why: "There's no undo for an undo, so the refund must succeed in the end. The saga id as an idempotency key means a retry never refunds twice; what still fails goes to a person.",
  },
];
