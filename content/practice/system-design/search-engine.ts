import type { Question } from "@tintelix/schema";

export const searchEngineQuestions: Question[] = [
  {
    id: "search-like",
    lesson: "search-engine",
    step: "like-scan",
    level: 1,
    type: "choice",
    prompt: "Why can't a B-tree index speed up WHERE body LIKE '%term%'?",
    options: ["A wildcard at the front leaves the tree no place to start", "B-tree indexes only work on columns that hold numbers", "The database only builds indexes for short text"],
    answer: 0,
    why: "A B-tree is sorted from the first character, so it can find words that start with something, not words found anywhere. The database reads every row instead.",
  },
  {
    id: "search-query-path",
    lesson: "search-engine",
    step: "inverted-index",
    level: 2,
    type: "order",
    prompt: "An inverted index is split by document into 20 shards. Put a two-word query's path in order.",
    items: ["Send the query to every shard", "Each shard looks up both words' postings and intersects them", "Each shard returns its best few matches", "The query servers merge them into one ranked list"],
    why: "Split by document, any shard may hold matches, so every shard answers, each with its own best few, and the query servers merge them: about 30 ms in all.",
  },
  {
    id: "search-hot-term",
    lesson: "search-engine",
    step: "hot-term",
    level: 2,
    type: "number",
    prompt: "During a big event, one query takes 2,083 searches a second. Its top results are cached, and 80% of those searches are answered from the cache. How many a second still reach the shards?",
    answer: 417,
    unit: "a second",
    trap: 1667,
    why: "Only the 20% that miss go on: 0.2 × 2,083 ≈ 417 a second, instead of 2,083 hitting the same shards again and again.",
    model: { inputs: { mode: 5 }, output: "hotToShards" },
  },
];
