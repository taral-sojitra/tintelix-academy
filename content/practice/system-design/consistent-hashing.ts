import type { Question } from "@tintelix/schema";

export const consistentHashingQuestions: Question[] = [
  {
    id: "ring-mod-n",
    lesson: "consistent-hashing",
    step: "mod-n",
    level: 2,
    type: "number",
    prompt: "4 cache servers split keys by hash(key) mod 4. A fifth server joins and the formula becomes mod 5. What share of keys now belong to a different server?",
    answer: 80,
    unit: "%",
    trap: 20,
    why: "A key stays put only if its hash gives the same answer mod 4 and mod 5, which happens for about 1 key in 5. The other 80% all miss at once and land on the database.",
    model: { inputs: {}, output: "modMovedPct" },
  },
  {
    id: "ring-find-server",
    lesson: "consistent-hashing",
    step: "ring",
    level: 1,
    type: "order",
    prompt: "Put the steps for finding which server holds a key on a hash ring in order.",
    items: ["Hash every server onto the circle", "Hash the key onto the same circle", "Walk clockwise from the key", "Stop at the first server you meet: it holds the key"],
    why: "A key belongs to the first server clockwise from it. So when a server joins, it takes over only the arc just before it, and every other server keeps its keys.",
  },
  {
    id: "ring-even-arcs",
    lesson: "consistent-hashing",
    step: "virtual-nodes",
    level: 2,
    type: "choice",
    prompt: "With one point each on the ring, one of 5 servers owns 36% of the keys against a fair 20%. What evens it out?",
    options: ["Give each server many points on the ring", "Add a sixth server", "Use a stronger hash function to place the servers"],
    answer: 0,
    why: "Many small arcs per server average out the luck of where each lands: with 100 points each, the largest owns 22%. A bigger machine can simply get more points.",
  },
];
