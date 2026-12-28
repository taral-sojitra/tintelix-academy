import type { Question } from "@tintelix/schema";

export const recursiveCteQuestions: Question[] = [
  {
    id: "rc-stop",
    lesson: "sql-recursive-cte",
    step: "chart",
    level: 2,
    type: "choice",
    prompt: "When does WITH RECURSIVE stop adding rounds?",
    options: ["When a round finds no new rows", "After a fixed number of rounds", "When it reaches the top of the chart"],
    answer: 0,
    why: "Each round reads the rows the last one found. When a round finds nobody, there's nothing to read, and it stops.",
  },
  {
    id: "rc-no-where",
    lesson: "sql-recursive-cte",
    step: "no-where",
    level: 2,
    type: "choice",
    prompt: "The starting query loses its WHERE manager_id IS NULL. What happens to the org chart?",
    options: ["Everyone starts a chart, so rows repeat", "The founder is left out of the chart", "The query keeps going and never stops"],
    answer: 0,
    why: "Every person begins a chart of their own, so each team is listed again under every manager above it.",
  },
  {
    id: "rc-months",
    lesson: "sql-recursive-cte",
    step: "months",
    level: 3,
    type: "tradeoff",
    prompt: "A sales chart must show every month from January to October, even a month with no orders. Where do the months come from?",
    options: [
      { text: "Make each month with a recursive CTE", why: "It makes every month whether or not anyone ordered; LEFT JOIN the sales to it." },
      { text: "GROUP BY month on the orders table", why: "A month with no orders has no rows to make a group, so it's missing." },
      { text: "date_trunc on each order's date", why: "It rounds the orders' own dates, so a month with none still never appears." },
    ],
    answer: 0,
  },
];
