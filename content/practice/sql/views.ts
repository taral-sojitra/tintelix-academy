import type { Question } from "@tintelix/schema";

export const viewsQuestions: Question[] = [
  {
    id: "vw-plan",
    lesson: "sql-views",
    step: "view-plan",
    level: 2,
    type: "choice",
    prompt: "What does Postgres do when you read customer_totals, a plain view?",
    options: ["Runs the view's query, joins and all", "Reads rows the view stored earlier", "Reads only the customers table"],
    answer: 0,
    why: "A view keeps no rows: Postgres puts its query in its place, so the plan still joins and groups. It saves writing the query, not running it.",
  },
  {
    id: "vw-refresh-order",
    lesson: "sql-views",
    step: "refresh",
    level: 2,
    type: "order",
    prompt: "Put the life of a materialized view's answer in order.",
    items: ["CREATE MATERIALIZED VIEW stores the answer", "New orders come in", "The view still shows the old answer", "REFRESH runs the query and replaces the rows"],
    why: "A stored answer is only as new as the last time it was made; REFRESH makes it again.",
  },
  {
    id: "vw-worth-it",
    lesson: "sql-views",
    step: "worth-it",
    level: 2,
    type: "choice",
    prompt: "The monthly report the long way reads 63 rows of orders. Once it's the materialized view monthly_sales, how many rows does reading it read?",
    options: ["10, the rows it stored", "63, every order behind it", "73, both"],
    answer: 0,
    why: "A materialized view keeps the report's rows, one per month, and reading it reads those, not the orders behind them.",
  },
];
