import type { Question } from "@tintelix/schema";

export const queryOrderQuestions: Question[] = [
  {
    id: "qo-run-order",
    lesson: "sql-query-order",
    step: "run-order",
    level: 2,
    type: "order",
    prompt: "Put these clauses in the order Postgres runs them.",
    items: ["FROM", "WHERE", "GROUP BY", "SELECT", "ORDER BY", "LIMIT"],
    why: "Postgres starts with the table, filters rows, groups them, then works out SELECT; sorting and cutting come last.",
  },
  {
    id: "qo-order-alias",
    lesson: "sql-query-order",
    step: "repeat",
    level: 2,
    type: "choice",
    prompt: "SELECT total * 0.9 AS discounted can be sorted with ORDER BY discounted, but WHERE discounted > 10000 fails. Why?",
    options: ["ORDER BY runs after SELECT; WHERE runs before it", "ORDER BY ignores names it can't find", "WHERE only accepts columns from the table, never numbers"],
    answer: 0,
    why: "By the time ORDER BY runs, SELECT has named the column. WHERE runs earlier, so repeat the expression there.",
  },
  {
    id: "qo-group-alias",
    lesson: "sql-query-order",
    step: "group-alias",
    level: 3,
    type: "tradeoff",
    prompt: "In Postgres, GROUP BY month works with a name from SELECT. Should code that may move to another database rely on it?",
    options: [
      { text: "No: repeat the expression or use a subquery", why: "Postgres looks the name up for you, but some databases, such as SQL Server, refuse it." },
      { text: "Yes: GROUP BY always runs after SELECT", why: "GROUP BY runs before SELECT; Postgres just bends the rule for names." },
      { text: "Yes: every SQL database allows it", why: "Some, such as SQL Server, refuse a SELECT name in GROUP BY." },
    ],
    answer: 0,
  },
];
