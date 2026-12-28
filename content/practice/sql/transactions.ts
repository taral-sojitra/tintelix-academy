import type { Question } from "@tintelix/schema";

export const transactionsQuestions: Question[] = [
  {
    id: "tx-halfway",
    lesson: "sql-transactions",
    step: "halfway",
    level: 2,
    type: "choice",
    prompt: "With no transaction, the app inserts an order, then a line with quantity 0 that breaks a rule, then takes a lamp from stock. What's left?",
    options: ["An order with no lines, stock taken", "Nothing: every write is undone", "All three writes, the line included"],
    answer: 0,
    why: "Each statement is kept as it finishes, so the order and the stock change stay while the bad line fails.",
  },
  {
    id: "tx-rolled-back",
    lesson: "sql-transactions",
    step: "rolled-back",
    level: 2,
    type: "order",
    prompt: "A transaction adds an order, then a line with quantity 0. Put what happens in order.",
    items: ["BEGIN starts the transaction", "The order is inserted, but not kept yet", "The line with quantity 0 breaks a rule", "Postgres rolls back, undoing the order too"],
    why: "Nothing in a transaction is kept until COMMIT, so when the line fails, the order before it goes too.",
  },
  {
    id: "tx-add-line",
    lesson: "sql-transactions",
    step: "add-a-line",
    level: 2,
    type: "choice",
    prompt: "Adding a Skipping Rope to order 26 means a new line and a bigger total. Why do both go in one transaction?",
    options: ["So nobody sees a line the total doesn't count", "So the new line gets the next id", "So Postgres works the total out itself"],
    answer: 0,
    why: "In one transaction, other requests see either neither change or both, never a line the total leaves out.",
  },
];
