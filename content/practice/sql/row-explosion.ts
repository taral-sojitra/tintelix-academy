import type { Question } from "@tintelix/schema";

export const rowExplosionQuestions: Question[] = [
  {
    id: "re-inflated",
    lesson: "sql-row-explosion",
    step: "inflated",
    level: 2,
    type: "choice",
    prompt: "sum(o.total) after joining orders to order_items comes out about three times too big. Why?",
    options: ["Each order's total is added once per line", "sum also adds each line's quantity to the total", "The join drops orders with one line"],
    answer: 0,
    why: "An order with four lines makes four joined rows, each carrying its whole total, so the sum counts it four times. Nothing errors.",
  },
  {
    id: "re-lines-sum",
    lesson: "sql-row-explosion",
    step: "lines-sum",
    level: 2,
    type: "tradeoff",
    prompt: "You need the revenue from all 60 orders, and your query already joins order_items. What should it add up?",
    options: [
      { text: "quantity times unit_price for each line", why: "Each joined row holds one line, so every rupee is counted once." },
      { text: "o.total, as it's already worked out", why: "Each order's total repeats once per line, so revenue comes out about three times too big." },
      { text: "o.total, divided by the number of lines", why: "It can be made to work, but it's roundabout, and breaks as soon as another join repeats the rows." },
    ],
    answer: 0,
  },
  {
    id: "re-sum-first",
    lesson: "sql-row-explosion",
    step: "sum-first",
    level: 3,
    type: "order",
    prompt: "Put these steps in order: the safe way to show each order's total beside its number of lines.",
    items: ["Group order_items by order_id, counting the lines", "Wrap that query in brackets and name it i", "Join orders to i on the order id", "Each order appears once, its total beside its line count"],
    why: "Folding the lines into one row per order before the join leaves nothing to repeat, so the total stays right.",
  },
];
