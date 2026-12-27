import type { Question } from "@tintelix/schema";

export const keyValueStoreQuestions: Question[] = [
  {
    id: "kv-quorum",
    lesson: "key-value-store",
    step: "quorum",
    level: 2,
    type: "choice",
    prompt: "Each key is kept on N = 3 nodes. A write waits for W of them and a read asks R. Which setting makes sure a read always sees the latest write?",
    options: ["W = 2 and R = 2", "W = 1 and R = 1", "W = 1 and R = 2"],
    answer: 0,
    why: "When W + R > N, the replicas a read asks always include one that took the latest write: 2 + 2 > 3. With 1 + 1 or 1 + 2, a read can ask only replicas that missed it.",
  },
  {
    id: "kv-hinted-handoff",
    lesson: "key-value-store",
    step: "hinted-handoff",
    level: 2,
    type: "number",
    prompt: "A store takes 20,000 writes a second, each kept on 3 of its 15 nodes, spread evenly. Node B dies, and node D takes B's copies with a hint saying they belong to B. How many writes a second does D take for B?",
    answer: 4000,
    unit: "a second",
    trap: 1333,
    why: "There are 20,000 × 3 = 60,000 copy-writes a second across 15 nodes, so each node takes 4,000. D takes B's 4,000 and hands them over when B comes back.",
    model: { inputs: { mode: 3 }, output: "hintRate" },
  },
  {
    id: "kv-siblings",
    lesson: "key-value-store",
    step: "vector-clocks",
    level: 3,
    type: "tradeoff",
    prompt: "Two shoppers on one account update the same cart at the same moment, on different nodes. The store must never refuse a write. What should it do?",
    options: [
      { text: "Keep both versions as siblings, and let the app merge them", why: "Vector clocks show the writes were concurrent, so neither wins. For a cart, the merge is the union of the items." },
      { text: "Keep the version with the later timestamp and drop the other", why: "Last write wins is simple, but it silently drops one shopper's item." },
      { text: "Refuse the second write until the first has reached every node", why: "The store promised never to refuse a write: a refused add-to-cart costs a sale." },
    ],
    answer: 0,
  },
];
