import type { Question } from "@tintelix/schema";

export const lagLeadQuestions: Question[] = [
  {
    id: "ll-no-partition",
    lesson: "sql-lag-lead",
    step: "no-partition",
    level: 2,
    type: "choice",
    prompt: "lag(ordered_at) OVER (ORDER BY ordered_at, id) has no PARTITION BY. Whose order is the one before?",
    options: ["The shop's previous order, whoever placed it", "The same customer's previous order", "The order with the next lower id"],
    answer: 0,
    why: "Without PARTITION BY the window is every order in the shop, so the gaps measure how busy the shop is, not how often a customer orders.",
  },
  {
    id: "ll-lead",
    lesson: "sql-lag-lead",
    step: "lead",
    level: 1,
    type: "choice",
    prompt: "Ordered by date within one customer's orders, what does lead(ordered_at) show for their latest order?",
    options: ["NULL: there's no row after it", "The same date again", "The date of the shop's next order"],
    answer: 0,
    why: "lead reads the next row in the window, and the latest order has none, so it's NULL.",
  },
  {
    id: "ll-usual-gap",
    lesson: "sql-lag-lead",
    step: "usual-gap",
    level: 2,
    type: "choice",
    prompt: "A query averages each customer's gaps between orders, found with lag. What happens to the NULL gap of their first order?",
    options: ["avg skips it", "It counts as 0, lowering the average", "The whole average becomes NULL"],
    answer: 0,
    why: "avg leaves NULLs out, so each customer's average covers only the gaps that exist.",
  },
];
