import type { Question } from "@tintelix/schema";

export const paymentSystemQuestions: Question[] = [
  {
    id: "payments-twice",
    lesson: "payment-system",
    step: "it-breaks",
    level: 2,
    type: "number",
    prompt: "A payment service charges the card, then records the result. In 1 of every 10,000 attempts it crashes in between, and the client's retry charges again. At 20 million attempts a day, how many customers a day are charged twice?",
    answer: 2000,
    unit: "customers a day",
    trap: 200,
    why: "20,000,000 ÷ 10,000 = 2,000 a day. The retry correctly reuses its idempotency key, but the server never recorded it, so it charges again.",
    model: { inputs: { mode: 2 }, output: "dupsPerDay" },
  },
  {
    id: "payments-intent",
    lesson: "payment-system",
    step: "intent",
    level: 2,
    type: "order",
    prompt: "Put the steps of charging a card safely in order.",
    items: ["Insert a PENDING row keyed by the client's idempotency key", "Commit it", "Call the card network", "Update the row to AUTHORIZED or FAILED"],
    why: "Recording the intent first means a crash leaves a PENDING row behind. The retry finds it and asks the network for that charge's status instead of charging again.",
  },
  {
    id: "payments-ledger",
    lesson: "payment-system",
    step: "ledger",
    level: 2,
    type: "choice",
    prompt: "Why record every movement of money in a double-entry ledger?",
    options: ["Debits always equal credits, so a mistake shows up as an imbalance", "Writing every movement twice makes each payment quicker to process", "It lets an old record be edited without anyone noticing a gap"],
    answer: 0,
    why: "Each movement is a debit on one account and an equal credit on another, and changes are new records, never edits. Any mistake breaks the balance instead of leaving a silent gap.",
  },
];
