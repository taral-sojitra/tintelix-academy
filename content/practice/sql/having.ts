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
    id: "hav-where-or-having",
    lesson: "sql-having",
    step: "categories",
    level: 2,
    type: "tradeoff",
    prompt: "You group products by category, but only the Books category matters. Where should category = 'Books' go?",
    options: [
      { text: "WHERE, so other rows never reach a bucket", why: "It drops rows before grouping, so only the books are grouped and counted." },
      { text: "HAVING, after the buckets are made", why: "It works, but every category is grouped and summed first, only for most buckets to be thrown away." },
      { text: "Either: they always run at the same time", why: "WHERE runs before GROUP BY and HAVING after it, so the choice changes how much work is done." },
    ],
    answer: 0,
  },
  {
    id: "hav-dupes",
    lesson: "sql-having",
    step: "duplicates",
    level: 2,
    type: "choice",
    prompt: "Two accounts may share an email address. Which query finds the emails used more than once?",
    options: ["GROUP BY email HAVING count(*) > 1", "WHERE count(email) > 1", "SELECT DISTINCT email FROM customers"],
    answer: 0,
    why: "Grouping by email makes one bucket per address, and HAVING keeps the buckets with more than one row. WHERE can't see a count, and DISTINCT hides repeats instead of finding them.",
  },
];
