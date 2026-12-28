import type { Question } from "@tintelix/schema";

export const rowNumberQuestions: Question[] = [
  {
    id: "rn-numbered",
    lesson: "sql-row-number",
    step: "numbered",
    level: 1,
    type: "choice",
    prompt: "row_number() OVER (PARTITION BY customer_id ORDER BY ordered_at): what number does each customer's oldest order get?",
    options: ["1, starting again for every customer", "Its place among all 60 orders in the shop", "Its order id"],
    answer: 0,
    why: "PARTITION BY restarts the count for each customer, and the ORDER BY inside OVER gives 1 to the oldest.",
  },
  {
    id: "rn-where-n",
    lesson: "sql-row-number",
    step: "where-n",
    level: 2,
    type: "choice",
    prompt: "A query numbers orders with row_number() OVER (…) AS n and adds WHERE n = 1 in the same SELECT. It fails. Why?",
    options: ["WHERE runs before the window is worked out", "row_number can't be used with PARTITION BY", "WHERE only takes columns with a table name"],
    answer: 0,
    why: "WHERE runs before windows and before SELECT names n. Number the rows in a WITH step, then filter in the main query.",
  },
  {
    id: "rn-tiebreak",
    lesson: "sql-row-number",
    step: "tiebreak",
    level: 2,
    type: "choice",
    prompt: "Orders 9 and 10 were both placed on 27 February. With row_number() OVER (ORDER BY ordered_at), which gets the lower number?",
    options: ["Either, and it can change between runs", "Order 9, since its id is lower", "Both get the same number, as they tie"],
    answer: 0,
    why: "row_number must give them different numbers, so Postgres picks an order itself. Add a tiebreaker: ORDER BY ordered_at, id.",
  },
];
