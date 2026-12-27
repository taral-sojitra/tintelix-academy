import type { Question } from "@tintelix/schema";

export const digitalWalletQuestions: Question[] = [
  {
    id: "wallet-cross-shard",
    lesson: "digital-wallet",
    step: "shard",
    level: 2,
    type: "number",
    prompt: "Wallets are split evenly across 20 shards by wallet ID. What share of transfers have the sender's and receiver's wallets on different shards?",
    answer: 95,
    unit: "%",
    trap: 5,
    why: "The receiver lands on the sender's shard only 1 time in 20, 5%, so 95% of transfers cross shards and need a saga instead of one local transaction.",
    model: { inputs: { mode: 3 }, output: "crossShardPct" },
  },
  {
    id: "wallet-events",
    lesson: "digital-wallet",
    step: "events",
    level: 3,
    type: "tradeoff",
    prompt: "A customer asks why their balance was wrong last Tuesday. How should the wallet keep its money?",
    options: [
      { text: "Append every transfer step to an event log and derive balances from it", why: "Any balance at any moment can be rebuilt by replaying its events, so the auditor gets the full story, and a bug found later is fixed by replaying." },
      { text: "Keep only each wallet's current balance, updated in place", why: "Nothing is left to show the steps that led to last Tuesday's balance." },
      { text: "Keep a snapshot of every wallet's balance at the end of each day", why: "It shows Tuesday's closing balance, not which transfer made it wrong." },
    ],
    answer: 0,
  },
  {
    id: "wallet-retry",
    lesson: "digital-wallet",
    step: "safe",
    level: 2,
    type: "choice",
    prompt: "A transfer request times out and the app sends it again. What stops the money moving twice?",
    options: ["A transfer ID from the app: a known ID gets the first result back", "The app waits a full minute before it sends any retry", "The receiver's shard refuses to credit the same wallet twice in a row"],
    answer: 0,
    why: "The ID is chosen once by the sender's app, so every retry of one transfer carries it, and the server answers a known ID with the result it already has.",
  },
];
