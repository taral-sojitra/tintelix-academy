import type { Question } from "@tintelix/schema";

export const stockExchangeQuestions: Question[] = [
  {
    id: "exchange-unfair",
    lesson: "stock-exchange",
    step: "it-breaks",
    level: 2,
    type: "choice",
    prompt: "Two buy orders race for the same sell order, each matched by a database transaction. Why is that unfair?",
    options: ["Whichever transaction commits first trades, not whoever sent first", "The database sorts the sell prices in the wrong order", "One of the two orders is lost when the two transactions clash over it"],
    answer: 0,
    why: "Fairness means best price first, then whoever came first at that price. Racing transactions decide by commit timing, which has nothing to do with who sent the order first.",
  },
  {
    id: "exchange-journal",
    lesson: "stock-exchange",
    step: "sequencer",
    level: 3,
    type: "tradeoff",
    prompt: "Each stock's order book lives in memory, which a crash wipes. How does the exchange recover without losing an order?",
    options: [
      { text: "Number and journal every order first; a standby replays the journal", why: "The engine's results follow from the journal alone, so the standby keeps an identical book and takes over within milliseconds." },
      { text: "Write the whole order book to disk after every single order", why: "Rewriting the whole book after every order is far more work than appending that one order to a journal." },
      { text: "Run two engines side by side, each taking orders from the brokers", why: "They could receive the orders in a different sequence and disagree about who traded." },
    ],
    answer: 0,
  },
  {
    id: "exchange-market-data",
    lesson: "stock-exchange",
    step: "market-data",
    level: 2,
    type: "number",
    prompt: "At the open, the exchange makes 170,940 market-data messages a second. Sent to each of 2,000 firms one by one, how many million messages a second is that?",
    answer: 342,
    unit: "million a second",
    trap: 171,
    why: "170,940 × 2,000 ≈ 342 million a second, and some firms would always hear first. Multicast sends each message once and every firm gets the same copy.",
    model: { inputs: { mode: 5 }, output: "unicastM" },
  },
];
