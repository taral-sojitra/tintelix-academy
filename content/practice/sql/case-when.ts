import type { Question } from "@tintelix/schema";

export const caseWhenQuestions: Question[] = [
  {
    id: "cw-no-else",
    lesson: "sql-case-when",
    step: "no-else",
    level: 1,
    type: "choice",
    prompt: "CASE WHEN country = 'India' THEN 'free delivery' END has no ELSE. What does a customer in the UK get?",
    options: ["NULL", "An empty label", "free delivery"],
    answer: 0,
    why: "When no rule is true and there's no ELSE, CASE gives NULL, not an empty string.",
  },
  {
    id: "cw-count-some",
    lesson: "sql-case-when",
    step: "count-some",
    level: 2,
    type: "choice",
    prompt: "Why does count(CASE WHEN coupon IS NOT NULL THEN 1 END) count only the orders with a coupon?",
    options: ["The rest get NULL, which count skips", "count adds up the 1s, and the rest give 0", "CASE removes the rows that match no rule"],
    answer: 0,
    why: "A CASE with no ELSE is NULL for every order without a coupon, and count(…) counts only values that aren't NULL.",
  },
  {
    id: "cw-fill-gaps",
    lesson: "sql-case-when",
    step: "fill-gaps",
    level: 2,
    type: "tradeoff",
    prompt: "A monthly report shows cancelled sales as sum(total) FILTER (WHERE status = 'cancelled'). Some months had none. What should the report do?",
    options: [
      { text: "Wrap it in coalesce(…, 0)", why: "A month with no cancelled orders gives sum nothing to add, so it's NULL; coalesce shows 0, as a report should." },
      { text: "Leave it: FILTER gives 0 for an empty month", why: "sum over no rows is NULL, not 0. Only count would say 0." },
      { text: "Use count in place of sum", why: "That counts the orders, not their value, and the report wants rupees." },
    ],
    answer: 0,
  },
];
