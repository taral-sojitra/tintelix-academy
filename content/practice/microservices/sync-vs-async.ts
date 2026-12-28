import type { Question } from "@tintelix/schema";

export const syncVsAsyncQuestions: Question[] = [
  {
    id: "sync-slow-email",
    lesson: "ms-sync-vs-async",
    step: "slow-email",
    level: 2,
    type: "choice",
    prompt: "Checkout calls Payments, Stock and Email in turn and waits for each. Email starts taking 2.5 s, and the gateway gives up after 2 s. What happens?",
    options: ["Every checkout fails, though cards are charged", "Checkouts work, and only receipts arrive late", "Only the receipts fail; orders go through fine"],
    answer: 0,
    why: "The whole chain now takes longer than the gateway allows, so every checkout ends in an error, after Payments has already charged the card.",
  },
  {
    id: "sync-backlog",
    lesson: "ms-sync-vs-async",
    step: "outage",
    level: 2,
    type: "number",
    prompt: "Orders publishes an OrderPlaced event for each order, 3,600 orders an hour. Email is down for 15 minutes. How many events are waiting in the broker when it comes back?",
    answer: 900,
    unit: "events",
    trap: 54000,
    why: "3,600 an hour is 60 a minute, and 60 × 15 minutes = 900. The broker holds them all; Email works through the pile and catches up, and no checkout failed.",
    model: { inputs: { mode: 3, ordersPerMin: 60, downMin: 15 }, output: "backlog" },
  },
  {
    id: "sync-must-wait",
    lesson: "ms-sync-vs-async",
    step: "choosing",
    level: 1,
    type: "choice",
    prompt: "Which call must Orders still wait for before it confirms an order?",
    options: ["Payments, to know the card went through", "Email, to know the receipt was sent", "Analytics, to know the sale was counted"],
    answer: 0,
    why: "Orders can't confirm without Payments' answer. Email and Analytics only need to know it happened, so they read the OrderPlaced event in their own time.",
  },
];
