import type { Question } from "@tintelix/schema";

export const queryPlanQuestions: Question[] = [
  {
    id: "qp-misestimate",
    lesson: "sql-query-plan",
    step: "misestimate",
    level: 3,
    type: "choice",
    prompt: "The planner expected 200 of customer 7's /checkout views, and there are none. Why was it so far off?",
    options: ["It treats the two conditions as unrelated", "Its statistics only count rows added this week", "EXPLAIN always guesses 200"],
    answer: 0,
    why: "1 in 20 views is customer 7's and 1 in 5 is /checkout, so it multiplies them; it can't know customer 7 never visits /checkout.",
  },
  {
    id: "qp-sort-order",
    lesson: "sql-query-plan",
    step: "sort",
    level: 2,
    type: "order",
    prompt: "Put the plan for SELECT … FROM page_views ORDER BY viewed_at DESC LIMIT 5 in the order its steps work.",
    items: ["Seq Scan reads all 20,000 page views", "Sort keeps the newest as they go by", "Limit returns 5 of them"],
    why: "A plan reads from the bottom up: each line passes its rows up to the one above, and Limit at the top stops after 5.",
  },
  {
    id: "qp-analyze-runs",
    lesson: "sql-query-plan",
    step: "really-runs",
    level: 2,
    type: "choice",
    prompt: "On a live database, someone runs EXPLAIN ANALYZE DELETE FROM order_items WHERE quantity > 2. What happens to the 21 lines?",
    options: ["They're really deleted", "Nothing: EXPLAIN only plans", "They're deleted, then put back"],
    answer: 0,
    why: "ANALYZE runs the statement to measure it. Wrap it in BEGIN … ROLLBACK, or use plain EXPLAIN, which only plans.",
  },
];
