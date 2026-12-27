import type { Question } from "@tintelix/schema";

export const ordersInventoryQuestions: Question[] = [
  {
    id: "inventory-oversold",
    lesson: "orders-inventory",
    step: "flash",
    level: 3,
    type: "number",
    prompt: "In a flash sale, 833 checkouts a second each read the stock, spend 2 seconds charging a card, then subtract a unit. When the last unit sells, how many checkouts have passed their check but not yet subtracted?",
    answer: 1667,
    unit: "checkouts",
    trap: 833,
    why: "Every checkout of the last 2 seconds is between its check and its subtract: 833 × 2 ≈ 1,667, each now selling a unit that isn't there.",
    model: { inputs: { mode: 2 }, output: "oversold" },
  },
  {
    id: "inventory-guarded",
    lesson: "orders-inventory",
    step: "guarded",
    level: 2,
    type: "choice",
    prompt: "Which way of taking a unit can never sell one that isn't there?",
    options: ["UPDATE … SET available = available − 1 WHERE item = X AND available ≥ 1", "SELECT the available count, then UPDATE it if it's still at least 1", "Read the stock into the app, subtract 1 there, then write the new count back"],
    answer: 0,
    why: "Checking and subtracting in one statement leaves no gap: one row changed means you got the unit, none means sold out. Reading first lets other checkouts slip in between.",
  },
  {
    id: "inventory-saga",
    lesson: "orders-inventory",
    step: "saga",
    level: 2,
    type: "order",
    prompt: "An order touches inventory, payments and fulfilment, with no shared transaction. Put the order saga's steps in order.",
    items: ["Reserve the stock, with an expiry", "Authorize the payment", "Mark the order placed"],
    why: "Reserving first means a paid order always has its unit. Each step has an undo ready: a declined payment releases the reservation.",
  },
];
