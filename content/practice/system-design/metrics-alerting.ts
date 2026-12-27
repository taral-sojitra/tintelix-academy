import type { Question } from "@tintelix/schema";

export const metricsAlertingQuestions: Question[] = [
  {
    id: "metrics-samples",
    lesson: "metrics-alerting",
    step: "the-ask",
    level: 1,
    type: "number",
    prompt: "60,000 servers each report 200 numbers, and every number is sampled every 15 seconds. How many samples a second arrive?",
    answer: 800000,
    unit: "a second",
    trap: 12000000,
    why: "60,000 × 200 = 12 million time series, and each gives one sample every 15 s: 12,000,000 ÷ 15 = 800,000 a second.",
    model: { inputs: {}, output: "sampleRate" },
  },
  {
    id: "metrics-rollups",
    lesson: "metrics-alerting",
    step: "rollups",
    level: 2,
    type: "choice",
    prompt: "Why keep old metrics as 1-minute and then 1-hour rollups, instead of every 15-second point?",
    options: ["A 30-day graph reads 720 points, not 172,800, and two years fit in 12 TB", "Raw points slowly lose their accuracy as they get older", "Rollups make the alerting rules fire sooner than raw points"],
    answer: 0,
    why: "Nobody needs 15-second detail from last year. Rollups keep the minimum, maximum, sum and count, enough for averages, peaks and totals, at a fraction of the points and space: two years raw would be about 76 TB.",
  },
  {
    id: "metrics-user-label",
    lesson: "metrics-alerting",
    step: "alerts",
    level: 3,
    type: "tradeoff",
    prompt: "A team wants to label their request metric with the raw request path, which includes each user's ID. What do you say?",
    options: [
      { text: "Keep labels bounded; put user IDs in logs and traces", why: "Each distinct set of label values is its own series. Bounded labels keep this metric at about 2,500 series." },
      { text: "Fine: it's the same metric with a more detailed label", why: "500,000 users make 25 million series from one metric, about 50 GB of memory." },
      { text: "Fine, as long as old points are rolled up after the first 15 days", why: "Rolling up shrinks old points, not the 25 million live series, and memory runs out long before then." },
    ],
    answer: 0,
  },
];
