import type { Question } from "@tintelix/schema";

export const distributedTransactionsQuestions: Question[] = [
  {
    id: "transactions-hot-item",
    lesson: "distributed-transactions",
    step: "two-phase",
    level: 3,
    type: "number",
    prompt: "With two-phase commit, each service holds a hot item's lock from prepare to commit: 40 ms per order. How many orders a second can that item take?",
    answer: 25,
    unit: "orders a second",
    trap: 50,
    why: "One order at a time, each holding the lock 40 ms: 1,000 ÷ 40 = 25 a second. A saga commits each step alone, so the lock is held only for the 20 ms of work: 50 a second.",
    model: { inputs: { mode: 1 }, output: "hotMax" },
  },
  {
    id: "transactions-coordinator",
    lesson: "distributed-transactions",
    step: "coordinator-down",
    level: 2,
    type: "choice",
    prompt: "Why is two-phase commit rarely used between services?",
    options: ["If the coordinator dies after prepare, every service keeps its locks", "It leaves some orders half done when a service fails", "It only works when every service runs the very same database software"],
    answer: 0,
    why: "Having voted yes, a service can't decide on its own whether to commit, so it holds its locks: here 30 s of a hot item locked and 900 orders blocked. That's why 2PC usually stays inside one database cluster.",
  },
  {
    id: "transactions-saga",
    lesson: "distributed-transactions",
    step: "saga",
    level: 2,
    type: "order",
    prompt: "Checkout creates the order, then charges the card, then asks Inventory to reserve the stock, and Inventory fails. Put what the saga does in order.",
    items: ["Create the order", "Charge the card", "Inventory fails to reserve the stock", "Refund the card", "Cancel the order"],
    why: "Each step commits in its own service. When a later one fails, compensating steps run backwards: the refund undoes the charge, then the order is cancelled. Each must be safe to run twice.",
  },
];
