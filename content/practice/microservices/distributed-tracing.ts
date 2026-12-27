import type { Question } from "@tintelix/schema";

export const distributedTracingQuestions: Question[] = [
  {
    id: "trace-slow-hop",
    lesson: "ms-distributed-tracing",
    step: "spans",
    level: 2,
    type: "choice",
    prompt: "Orders' p99 is 1,810 ms and Payments' is 1,620 ms. A trace's waterfall shows fraud-check taking 1,590 ms of its own. Which hop should be made faster?",
    options: ["Fraud-check: nearly all of the time is its own", "Orders: its p99 is the highest of the services", "Payments: every slow checkout passes through it"],
    answer: 0,
    why: "Orders and Payments look slow because they wait on the call below them. The waterfall shows whose own time it is: fraud-check's 1,590 ms.",
  },
  {
    id: "trace-head-sampling",
    lesson: "ms-distributed-tracing",
    step: "sampling",
    level: 2,
    type: "number",
    prompt: "There are 2,000,000 checkouts a day, and 2% are slow. Head sampling keeps 5% of traces, decided at the start. How many slow traces does it keep a day?",
    answer: 2000,
    unit: "traces",
    trap: 100000,
    why: "40,000 checkouts are slow, and head sampling keeps 5% of those, 2,000, because it decides before anyone knows a trace will be slow. Tail sampling keeps all 40,000.",
    model: { inputs: { mode: 4, samplePct: 5 }, output: "headSlowKept" },
  },
  {
    id: "trace-evidence-order",
    lesson: "ms-distributed-tracing",
    step: "connected",
    level: 1,
    type: "order",
    prompt: "Checkout has slowed down. Put the evidence in the order you'd follow it.",
    items: ["A dashboard shows Checkout's p99 jump", "An example trace shows fraud-check is the slow hop", "Log lines found by trace id show what the scorer answered"],
    why: "Metrics say something's wrong, a trace says where, and the logs say why. Ids on all three let you jump from one to the next.",
  },
];
