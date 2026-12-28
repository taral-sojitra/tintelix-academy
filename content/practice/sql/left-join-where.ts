import type { Question } from "@tintelix/schema";

export const leftJoinWhereQuestions: Question[] = [
  {
    id: "ljw-on",
    lesson: "sql-left-join-where",
    step: "on-test",
    level: 2,
    type: "choice",
    prompt: "Moving o.status = 'cancelled' from WHERE into the LEFT JOIN's ON brings back the customers with no cancelled order. Why?",
    options: ["It picks which orders join, not which rows stay", "ON runs after WHERE, so it undoes the filter", "ON ignores any test on the right-hand table"],
    answer: 0,
    why: "In ON, the test decides which orders get matched. A customer with none still keeps a row, of NULLs. In WHERE, it drops rows after the join.",
  },
  {
    id: "ljw-count-trap",
    lesson: "sql-left-join-where",
    step: "count-trap",
    level: 2,
    type: "number",
    prompt: "Of the 20 customers, 10 have a cancelled order. Counting with LEFT JOIN orders, WHERE o.status = 'cancelled' and GROUP BY customer, how many rows does the page show?",
    answer: 10,
    unit: "rows",
    trap: 20,
    why: "WHERE drops every customer without a cancelled order before GROUP BY sees them, so no one gets a 0: only the 10 come back.",
  },
  {
    id: "ljw-is-null",
    lesson: "sql-left-join-where",
    step: "is-null",
    level: 2,
    type: "choice",
    prompt: "After a LEFT JOIN with the status test in ON, which test on the right table does belong in WHERE?",
    options: ["o.id IS NULL, for rows ON found no match for", "o.status = 'shipped', to keep shipped orders", "None: every test belongs in ON"],
    answer: 0,
    why: "IS NULL keeps exactly the rows that found no match, such as customers with no shipped order. Any other test there turns the LEFT JOIN back into an inner join.",
  },
];
