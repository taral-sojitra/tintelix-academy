import type { Question } from "@tintelix/schema";

export const distinctQuestions: Question[] = [
  {
    id: "dis-country-rows",
    lesson: "sql-distinct",
    step: "every-country",
    level: 1,
    type: "number",
    prompt: "The 20 customers live in 4 countries. How many rows does SELECT country FROM customers return?",
    answer: 20,
    unit: "rows",
    trap: 4,
    why: "Without DISTINCT, each customer gives one row, so the countries repeat: India comes back 17 times.",
  },
  {
    id: "dis-whole-row",
    lesson: "sql-distinct",
    step: "one-more-column",
    level: 2,
    type: "choice",
    prompt: "SELECT DISTINCT name, country FROM customers returns 20 rows, with India 17 times. Why didn't DISTINCT fold them?",
    options: ["It compares whole rows, and every name differs", "It only works on a single column", "It needs ORDER BY to find repeats"],
    answer: 0,
    why: "DISTINCT drops a row only when every column matches another row. No two customers share a name, so no row is a repeat.",
  },
  {
    id: "dis-nulls",
    lesson: "sql-distinct",
    step: "nulls-together",
    level: 2,
    type: "choice",
    prompt: "Four customers have no city. How many NULL rows does SELECT DISTINCT city return?",
    options: ["One", "Four", "None"],
    answer: 0,
    why: "Unlike =, where NULL never matches anything, DISTINCT treats NULLs as the same, so the four fold into one NULL row.",
  },
];
