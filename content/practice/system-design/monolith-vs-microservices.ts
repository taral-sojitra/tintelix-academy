import type { Question } from "@tintelix/schema";

export const monolithVsMicroservicesQuestions: Question[] = [
  {
    id: "monolith-deploy-line",
    lesson: "monolith-vs-microservices",
    step: "monolith",
    level: 1,
    type: "number",
    prompt: "8 teams share one program. Each team wants 2 deploys a day, each deploy takes 45 minutes, and only one can run at a time. How many hours a day is the deploy line busy?",
    answer: 12,
    unit: "hours",
    trap: 1.5,
    why: "16 deploys × 45 minutes = 720 minutes, 12 hours a day, one after another. And one bad change rolls back everyone's.",
    model: { inputs: {}, output: "deployLineHours" },
  },
  {
    id: "monolith-availability",
    lesson: "monolith-vs-microservices",
    step: "network-calls",
    level: 2,
    type: "choice",
    prompt: "After the split, checkout needs 5 services up at once, each 99.9% available. How available is checkout?",
    options: ["About 99.5%, lower than any one service", "99.9%, the same as each service", "Higher than 99.9%, because the work is spread"],
    answer: 0,
    why: "All 5 must be up, so their availabilities multiply: 0.999^5 ≈ 99.5%, about 3 h 36 min down a month where one process gave 99.9%.",
  },
  {
    id: "monolith-when-to-split",
    lesson: "monolith-vs-microservices",
    step: "recap",
    level: 3,
    type: "tradeoff",
    prompt: "A new product has 2 teams and even load across its parts. Should it start as microservices?",
    options: [
      { text: "A well-organised monolith first; split when teams or load demand it", why: "Inside one process, calls take microseconds and there are no distributed transactions. Splitting later is easier when the modules are already clean." },
      { text: "Split into services from day one, one per feature", why: "You pay for network calls, lower combined availability and distributed transactions, with no team or load reason yet." },
      { text: "One big program; give it structure later if needed", why: "It's quick at first, but tangled code makes the later split, when it's needed, far harder." },
    ],
    answer: 0,
  },
];
