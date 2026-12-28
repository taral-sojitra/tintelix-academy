import type { Question } from "@tintelix/schema";

export const aggregatesQuestions: Question[] = [
  {
    id: "agg-average",
    lesson: "sql-aggregates",
    step: "shipped",
    level: 2,
    type: "number",
    prompt: "The 14 shipped orders are worth ₹91,999 in all. What does round(avg(total)) give over them?",
    answer: 6571,
    unit: "rupees",
    trap: 91999,
    why: "avg divides the sum by the rows WHERE kept: 91,999 ÷ 14 is 6,571.36, and round trims it to 6,571. sum would give the 91,999.",
  },
  {
    id: "agg-nothing",
    lesson: "sql-aggregates",
    step: "nothing",
    level: 2,
    type: "choice",
    prompt: "No order has the status 'returned'. What does SELECT count(*), sum(total) FROM orders WHERE status = 'returned' give?",
    options: ["0 and NULL", "0 and 0", "No row at all"],
    answer: 0,
    why: "With no rows, count says 0, but sum has nothing to add and says NULL. coalesce(sum(total), 0) gives the page a number.",
  },
  {
    id: "agg-plain",
    lesson: "sql-aggregates",
    step: "plain-column",
    level: 2,
    type: "choice",
    prompt: "SELECT status, count(*) FROM orders fails. Why?",
    options: ["One row can't show four different statuses", "status is a word SQL keeps for itself", "count(*) needs a column in its brackets"],
    answer: 0,
    why: "count(*) folds all 60 orders into one row, but status has four values, so Postgres can't say which that row would show. GROUP BY gives each status its own row.",
  },
];
