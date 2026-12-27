import type { Question } from "@tintelix/schema";

export const latencyPercentilesQuestions: Question[] = [
  {
    id: "latency-which-number",
    lesson: "latency-percentiles",
    step: "watch-the-tail",
    level: 1,
    type: "choice",
    prompt: "A service answers 95% of requests in 2 ms and 5% in 200 ms. Which number on its dashboard shows the slow requests?",
    options: ["The average, about 12 ms", "The median (p50), 2 ms", "p99, 200 ms"],
    answer: 2,
    why: "The average blends both humps into 12 ms, a speed no request actually had, and the median sits in the fast hump. p99 lands in the slow hump, so it's the number that moves when users feel the wait.",
  },
  {
    id: "latency-fan-out-share",
    lesson: "latency-percentiles",
    step: "fan-out",
    level: 2,
    type: "number",
    prompt: "Each backend call is slow 1% of the time. A page makes 10 calls at once and waits for all of them. What share of pages are slow?",
    answer: 9.6,
    trap: 1,
    unit: "%",
    why: "A page is fast only if all 10 calls are: 0.99^10 ≈ 0.904, so about 9.6% of pages wait on a slow call, nearly ten times one call's 1%.",
    model: { inputs: { slowPct: 1, calls: 10 }, output: "pageSlowPct" },
  },
  {
    id: "latency-fix-the-tail",
    lesson: "latency-percentiles",
    step: "hedge",
    level: 2,
    type: "tradeoff",
    prompt: "A page's p99 is 200 ms because about 1 call in 100 is slow, on any server. Which change brings the tail down?",
    options: [
      { text: "Resend any call still waiting after 10 ms, and keep the first reply", why: "Hedging. Only about 1% of calls get a second copy and the copy is almost always fast, so page p99 drops to about 12 ms for about 1% more load." },
      { text: "Add more servers so each call is less likely to wait", why: "The slow 1% can happen on any server, so more servers don't remove it: each call can still be the slow one." },
      { text: "Raise the timeout to 500 ms so slow calls can finish", why: "A longer timeout only waits longer for the slow call. Pages get no faster, and failing ones get slower." },
    ],
    answer: 0,
  },
];
