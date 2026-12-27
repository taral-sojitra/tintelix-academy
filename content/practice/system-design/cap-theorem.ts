import type { Question } from "@tintelix/schema";

export const capTheoremQuestions: Question[] = [
  {
    id: "cap-refused",
    lesson: "cap-theorem",
    step: "choose-consistency",
    level: 2,
    type: "number",
    prompt: "A database keeps 2 copies at site A and 1 at site B, and 30% of its 30,000 requests a second reach site B. The link between the sites fails, and the system chooses consistency. How many requests a second fail?",
    answer: 9000,
    unit: "a second",
    trap: 30000,
    why: "Only the side with a majority, site A with 2 of 3 copies, keeps answering. Site B refuses its 30%: 0.3 × 30,000 = 9,000 a second, until the link heals. Nobody reads old data.",
    model: { inputs: { mode: 1 }, output: "errorRps" },
  },
  {
    id: "cap-stay-available",
    lesson: "cap-theorem",
    step: "choose-availability",
    level: 2,
    type: "choice",
    prompt: "During the split, site B chooses availability: it keeps answering from its own copy and accepts writes. What does that cost?",
    options: ["Some answers miss site A's latest writes, and conflicting writes must be merged when the link heals", "30% of requests are refused", "Site A stops taking writes"],
    answer: 0,
    why: "Nobody is refused, but site B can't see site A's latest changes. When the link heals, the writes made on both sides must be merged, and two writes to the same item conflict.",
  },
  {
    id: "cap-per-request",
    lesson: "cap-theorem",
    step: "pacelc",
    level: 3,
    type: "tradeoff",
    prompt: "To survive losing a region, the copies now sit in different regions, and a consistent write waits 66 ms instead of 2 ms. Like counts and bank balances live in the same database. What do you do?",
    options: [
      { text: "Choose per request: consistent writes for balances, fast local ones for likes", why: "Many databases let each request choose. Pay the round trip only where a stale answer would really hurt." },
      { text: "Make every write consistent", why: "Every like then pays 66 ms for a guarantee it doesn't need." },
      { text: "Make every write fast and local", why: "A balance could then miss its latest payment, which is exactly what consistency is for." },
    ],
    answer: 0,
  },
];
