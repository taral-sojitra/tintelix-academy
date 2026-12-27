import type { Question } from "@tintelix/schema";

export const availabilityQuestions: Question[] = [
  {
    id: "availability-chain",
    lesson: "availability",
    step: "every-team-green",
    level: 1,
    type: "number",
    prompt: "A checkout crosses 5 services in a row, each up 99.9% of the time. Out of a million checkouts, about how many find a service down?",
    answer: 4990,
    unit: "checkouts",
    trap: 1000,
    why: "In a chain every service must be up: 0.999^5 ≈ 0.995, so about 5 in 1,000 checkouts fail. That's 4,990 in a million, five times one service's 1,000, and about 3.6 hours down a month against one service's 44 minutes.",
    model: { inputs: {}, output: "failedPerMillion" },
  },
  {
    id: "availability-two-copies",
    lesson: "availability",
    step: "two-copies",
    level: 2,
    type: "choice",
    prompt: "A service runs two copies that fail independently, each up 99.9%. How available is the pair?",
    options: ["99.9%", "99.95%", "99.9999%"],
    answer: 2,
    why: "The pair is down only when both copies are: 0.001 × 0.001 = one in a million, so 99.9999%.",
  },
  {
    id: "availability-rank-setups",
    lesson: "availability",
    step: "shared-fate",
    level: 2,
    type: "order",
    prompt: "A checkout crosses 5 services, each copy up 99.9%. Order these setups from most to least available.",
    items: ["Two independent copies of each service", "Two copies of each that share a 0.05% failure", "One copy of each service"],
    why: "Independent pairs make each hop 99.9999%. A shared failure, such as one rack or one bad deploy, caps a hop near 99.95%, about 99.75% for the path. A single copy leaves the path at 99.5%.",
  },
];
