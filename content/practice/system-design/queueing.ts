import type { Question } from "@tintelix/schema";

export const queueingQuestions: Question[] = [
  {
    id: "queueing-ninety-busy",
    lesson: "queueing",
    step: "evening-peak",
    level: 2,
    type: "number",
    prompt: "A worker takes 10 ms per request and is 90% busy. With wait ≈ busy ÷ (1 − busy) × work, how long does a request take from arrival to answer?",
    answer: 100,
    trap: 10,
    unit: "ms",
    why: "Wait ≈ 0.9 ÷ 0.1 × 10 ms = 90 ms, plus its own 10 ms of work: 100 ms, ten times the work itself.",
    model: { inputs: { traffic: 90 }, output: "responseMs" },
  },
  {
    id: "queueing-the-last-few-percent",
    lesson: "queueing",
    step: "the-curve",
    level: 1,
    type: "choice",
    prompt: "A worker goes from 50% busy to 95% busy. What happens to the time a request spends waiting in line?",
    options: ["It roughly doubles", "It grows about 19-fold", "It stays about the same"],
    answer: 1,
    why: "Wait grows with busy ÷ (1 − busy): 0.5 ÷ 0.5 = 1 at half busy, 0.95 ÷ 0.05 = 19 near full. The last few percent of busyness cost the most.",
  },
  {
    id: "queueing-evening-fix",
    lesson: "queueing",
    step: "add-worker",
    level: 2,
    type: "tradeoff",
    prompt: "At the evening peak one worker is 90% busy and requests take about 100 ms. What helps most?",
    options: [
      { text: "Add a second worker sharing the same line", why: "Each is then 45% busy, and a request takes about 13 ms: the spare capacity soaks up the bunches." },
      { text: "Make each request 10% faster", why: "It helps, but at 9 ms a request the worker is still 81% busy, so a request still takes about 47 ms." },
      { text: "Let the line grow: it clears overnight", why: "Every evening's requests still wait about 100 ms. The waiting is the problem, not the backlog." },
    ],
    answer: 0,
  },
];
