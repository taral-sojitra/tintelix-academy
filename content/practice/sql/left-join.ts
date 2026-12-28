import type { Question } from "@tintelix/schema";

export const leftJoinQuestions: Question[] = [
  {
    id: "lj-count-star",
    lesson: "sql-left-join",
    step: "count-star",
    level: 2,
    type: "choice",
    prompt: "Aditya Kulkarni has never ordered. After customers LEFT JOIN orders, grouped by customer, what do count(*) and count(o.id) show for him?",
    options: ["1 and 0", "0 and 0", "1 and 1"],
    answer: 0,
    why: "He still gets one row, of NULLs, and count(*) counts rows. count(o.id) counts values, and skips the NULL.",
  },
  {
    id: "lj-spent",
    lesson: "sql-left-join",
    step: "spent",
    level: 2,
    type: "choice",
    prompt: "After customers LEFT JOIN orders, what is sum(o.total) for a customer with no orders, and how do you make the page show 0?",
    options: ["NULL; wrap it in coalesce(…, 0)", "0 already, so nothing to do", "An error; use an inner join"],
    answer: 0,
    why: "A sum over a row of NULLs has nothing to add, so it's NULL. coalesce turns it into 0.",
  },
  {
    id: "lj-last-order",
    lesson: "sql-left-join",
    step: "last-order",
    level: 2,
    type: "tradeoff",
    prompt: "You want a list of customers to win back, with those who never ordered at the top. Which way?",
    options: [
      { text: "LEFT JOIN, sorted by last order NULLS FIRST", why: "Every customer stays, and those with no order date come first, then the ones away longest." },
      { text: "JOIN, sorted by last order, oldest first", why: "The inner join drops the 5 who never ordered: the very people to win back." },
      { text: "LEFT JOIN, sorted by last order, oldest first", why: "Going up, NULLs sort last, so those who never ordered end up at the bottom." },
    ],
    answer: 0,
  },
];
