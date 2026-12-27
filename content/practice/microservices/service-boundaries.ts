import type { Question } from "@tintelix/schema";

export const serviceBoundariesQuestions: Question[] = [
  {
    id: "sb-product-meanings",
    lesson: "ms-service-boundaries",
    step: "contexts",
    level: 2,
    type: "choice",
    prompt: "Catalog, Stock, Shipping and Orders each mean something different by a Product. What should their services share about one?",
    options: ["Only an id, such as the SKU", "One Product class with all 9 fields", "A copy of every other team's fields"],
    answer: 0,
    why: "Each team's word keeps one meaning inside its own bounded context: Stock needs a count, Shipping a weight. They share only the id, so no team edits another's model.",
  },
  {
    id: "sb-split-deploys",
    lesson: "ms-service-boundaries",
    step: "wrong-lines",
    level: 2,
    type: "number",
    prompt: "Discount rules are split between Orders and Payments, and 40% of this week's 30 changes need both services. Each change deploys every service it touches. How many deploys is that this week?",
    answer: 42,
    unit: "deploys",
    trap: 30,
    why: "12 changes need both services and the other 18 need one: 18 + 2 × 12 = 42. Moving the discount code into one service brings it back near one deploy a change.",
    model: { inputs: { mode: 3, changesPerWeek: 30, crossPct: 40 }, output: "capDeploys" },
  },
  {
    id: "sb-fix-lines",
    lesson: "ms-service-boundaries",
    step: "fix-lines",
    level: 2,
    type: "tradeoff",
    prompt: "Orders holds the discount rules and Payments the money, and half of all changes need both teams. What should they do?",
    options: [
      { text: "Move the discount code so one service owns the rule", why: "Most changes stay inside one service again: one team, one deploy, no shared release date." },
      { text: "Agree a weekly slot to deploy the two together", why: "That's a distributed monolith: network calls between services that still can't ship on their own." },
      { text: "Have Orders call Payments over the network for each discount check", why: "The rule is still split: one more network call per checkout, and both teams still change together." },
    ],
    answer: 0,
  },
];
