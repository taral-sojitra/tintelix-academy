import type { Question } from "@tintelix/schema";

export const runningTotalsQuestions: Question[] = [
  {
    id: "rt-by-day",
    lesson: "sql-running-totals",
    step: "by-day",
    level: 3,
    type: "order",
    prompt: "A query reads sum(sum(total)) OVER (ORDER BY ordered_at) with GROUP BY ordered_at. Put what happens in order.",
    items: ["GROUP BY makes one row per day", "The inner sum totals each day's orders", "The window adds the day totals up in date order", "Each day shows its revenue so far"],
    why: "Read it from the inside out: GROUP BY and the inner sum make the day totals, then the window runs over those rows.",
  },
  {
    id: "rt-peers",
    lesson: "sql-running-totals",
    step: "peers",
    level: 2,
    type: "choice",
    prompt: "Orders 3 and 4 were both placed on 17 January. What does sum(total) OVER (ORDER BY ordered_at) show for them?",
    options: ["The same figure, the end-of-day total", "Order 3's total so far, then order 4's", "Nothing until the day is over"],
    answer: 0,
    why: "By default the window takes in every row with the same date, so both show the running total at the end of that day. A tiebreaker makes each its own step.",
  },
  {
    id: "rt-year-so-far",
    lesson: "sql-running-totals",
    step: "by-month",
    level: 2,
    type: "tradeoff",
    prompt: "A report grouped by month wants each month's sales and the year so far. What gives the year so far?",
    options: [
      { text: "A window adding the months up in order", why: "sum over the month totals, ordered by month, gives each month everything up to it." },
      { text: "A window over every month at once, OVER ()", why: "That's the whole year's total on every row, not the total so far." },
      { text: "Another GROUP BY on month", why: "It gives each month's own sales again, without the months before added on." },
    ],
    answer: 0,
  },
];
