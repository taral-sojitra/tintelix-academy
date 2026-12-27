import type { Question } from "@tintelix/schema";

export const cachingQuestions: Question[] = [
  {
    id: "caching-cache-aside",
    lesson: "caching",
    step: "slow-mo",
    level: 1,
    type: "order",
    prompt: "Put a cache-aside read in order, for a key the cache doesn't have yet.",
    items: ["Ask the cache", "On a miss, read the database", "Store a copy in the cache", "Answer the next read of that key from the cache"],
    why: "Every read asks the cache first. A miss goes on to the database, and the copy the app stores turns the next read of that key into a hit.",
  },
  {
    id: "caching-expiry-storm",
    lesson: "caching",
    step: "jitter",
    level: 2,
    type: "tradeoff",
    prompt: "Every key was stored during the same warm-up with the same 1-hour lifetime, so once an hour every read misses at once and the database floods. What fixes it?",
    options: [
      { text: "Give each key a slightly random lifetime, say 60 minutes ± 10%", why: "Keys then expire a few at a time across the hour, each costing one miss, and the database's load stays flat at about 17%." },
      { text: "Make every key's lifetime longer, say 6 hours", why: "The flood comes less often, but every key still expires in the same second when it does." },
      { text: "Add enough database capacity to absorb the hourly flood of misses", why: "You'd pay all hour for a few seconds of flood, and the keys would still expire together." },
    ],
    answer: 0,
  },
  {
    id: "caching-database-reads",
    lesson: "caching",
    step: "recap",
    level: 1,
    type: "number",
    prompt: "6,000 reads arrive a second and the cache's hit rate is 82%. How many reads a second still reach the database?",
    answer: 1080,
    unit: "a second",
    trap: 4920,
    why: "Only misses reach the database: (1 − 0.82) × 6,000 = 1,080 a second. That's why going from a 90% to a 95% hit rate halves the database's work.",
    model: { inputs: { hitRate: 0.82 }, output: "dbReads" },
  },
];
