import type { Question } from "@tintelix/schema";

export const shardingQuestions: Question[] = [
  {
    id: "sharding-by-range",
    lesson: "sharding",
    step: "by-range",
    level: 1,
    type: "choice",
    prompt: "Orders are split into 5 shards by order id range. Why does one shard take every new write?",
    options: ["Order ids only grow, so every new order falls in the last range", "Range sharding always writes to the first shard", "The other shards are read-only"],
    answer: 0,
    why: "Neighbouring ids live together, which helps range queries, but a key that only grows sends all new writes to the newest shard while the rest sit idle.",
  },
  {
    id: "sharding-choose-split",
    lesson: "sharding",
    step: "by-hash",
    level: 2,
    type: "tradeoff",
    prompt: "The shop must store 20,000 new orders a second across 5 shards. How should it split them?",
    options: [
      { text: "By a hash of the order id", why: "New orders scatter evenly, 4,000 a second per shard. The price: a query for this week's orders has to ask all 5 shards and merge the answers." },
      { text: "By order id range", why: "This week's orders would sit on one shard, but so would every new write, leaving the others idle." },
      { text: "One primary with read replicas", why: "One primary takes 5,000 writes a second; replicas add reads, not writes." },
    ],
    answer: 0,
  },
  {
    id: "sharding-hot-key",
    lesson: "sharding",
    step: "hot-key",
    level: 3,
    type: "number",
    prompt: "5 shards split 20,000 writes a second by hash. In a flash sale one product takes 30% of all writes, and its key always hashes to the same shard. How many writes a second does that shard take?",
    answer: 8800,
    unit: "a second",
    trap: 6000,
    why: "The hot product brings 0.3 × 20,000 = 6,000, and the shard still gets its fifth of the other 14,000: 2,800. That's 8,800, 176% of the 5,000 a shard can take. Hashing evens out keys, not traffic.",
    model: { inputs: { scheme: 2, hotPct: 30 }, output: "hottestLoad" },
  },
];
