import type { Question } from "@tintelix/schema";

export const havingQuestions: Question[] = [
  {
    id: "hav-alias",
    lesson: "sql-having",
    step: "alias",
    level: 2,
    type: "choice",
    prompt: "A query has sum(total) AS spent, then HAVING spent > 15000, and it fails. Why?",
    options: ["SELECT names its columns after HAVING runs", "HAVING can only compare numbers, never names", "spent must be in GROUP BY first"],
    answer: 0,
    why: "HAVING runs before SELECT, so the name spent doesn't exist yet. Repeat the sum: HAVING sum(total) > 15000.",
  },
  {
    id: "hav-only-having",
    lesson: "sql-having",
    step: "categories",
    level: 2,
    type: "choice",
    prompt: "Products are grouped by category. Which of these tests can only go in HAVING?",
    options: ["count(*) >= 4", "category = 'Books'", "price < 1000"],
    answer: 0,
    why: "count(*) is a bucket's summary, which exists only after GROUP BY. The other two test single rows, so they belong in WHERE; price isn't grouped, so HAVING price < 1000 fails outright.",
  },
  {
    id: "hav-dupes",
    lesson: "sql-having",
    step: "duplicates",
    level: 2,
    type: "choice",
    prompt: "In a table with no rule against repeats, two accounts might share an email. Which query finds the emails used more than once?",
    options: ["SELECT email FROM customers GROUP BY email HAVING count(*) > 1", "SELECT email FROM customers WHERE count(*) > 1", "SELECT DISTINCT email FROM customers"],
    answer: 0,
    why: "Grouping by email makes one bucket per address, and HAVING keeps the buckets with more than one row. WHERE can't see a count, and DISTINCT hides repeats instead of finding them.",
  },
];
