import type { Question } from "@tintelix/schema";

export const indexingQuestions: Question[] = [
  {
    id: "indexing-few-levels",
    lesson: "indexing",
    step: "b-tree",
    level: 2,
    type: "choice",
    prompt: "A B+ tree index finds one customer's row among 10,000,000 by reading only about 5 pages. How?",
    options: ["Each page points to about 100 more, so 4 levels reach 10 million rows", "It keeps the whole table in memory, sorted by customer", "It jumps to the row by counting from the table's start"],
    answer: 0,
    why: "Each level multiplies what the tree can reach by its fanout: 100 × 100 × 100 × 100 is 100 million. So a lookup reads 4 pages down the tree and 1 for the row.",
  },
  {
    id: "indexing-covering",
    lesson: "indexing",
    step: "range",
    level: 3,
    type: "tradeoff",
    prompt: "A dashboard lists the last hour's 1,000 orders using an index on created_at and takes about 101 ms, nearly all of it fetching each order's row from the table. What helps most?",
    options: [
      { text: "A covering index that also stores the columns the dashboard shows", why: "The query reads everything from the index's leaves and skips the 1,000 trips back to the table: about 1 ms." },
      { text: "A separate index on each of the columns the dashboard filters or shows", why: "It doesn't remove the 1,000 fetches, and every extra index slows every insert." },
      { text: "Drop the index and scan the table in one pass", why: "A scan reads all 100,000 pages: about 10 s instead of 101 ms." },
    ],
    answer: 0,
  },
  {
    id: "indexing-write-tax",
    lesson: "indexing",
    step: "write-tax",
    level: 2,
    type: "number",
    prompt: "Each insert spends 50 microseconds on every B+ tree it updates, so the table alone takes 20,000 inserts a second. You add 4 more indexes. How many inserts a second can it take now?",
    answer: 4000,
    unit: "a second",
    trap: 20000,
    why: "Each insert now updates 5 trees: 5 × 50 = 250 microseconds, so 4,000 a second, 80% less. Nothing looks slow; throughput just quietly drops.",
    model: { inputs: { secondary: 4 }, output: "insertRate" },
  },
];
