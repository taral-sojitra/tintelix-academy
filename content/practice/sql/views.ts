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
    type: "number",
    prompt: "The monthly report the long way reads 63 rows. The materialized view monthly_sales stores one row for each of the 10 months. How many rows does reading monthly_sales read?",
    answer: 10,
    unit: "rows",
    trap: 63,
    why: "Reading a materialized view reads its stored rows, one per month, not the orders behind them.",
  },
];
