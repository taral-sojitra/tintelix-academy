import type { Question } from "@tintelix/schema";

export const messageQueuesQuestions: Question[] = [
  {
    id: "queues-backlog",
    lesson: "message-queues",
    step: "queue",
    level: 2,
    type: "number",
    prompt: "4 workers handle 500 jobs a second. A flash sale sends 2,000 jobs a second for 30 s, into a queue. How big does the backlog get?",
    answer: 45000,
    unit: "jobs",
    trap: 60000,
    why: "Jobs arrive 1,500 a second faster than the workers take them, for 30 s: 1,500 × 30 = 45,000. None are lost; the queue turns the spike into a delay.",
    model: { inputs: { mode: 1 }, output: "peakBacklog" },
  },
  {
    id: "queues-poison",
    lesson: "message-queues",
    step: "dead-letters",
    level: 2,
    type: "tradeoff",
    prompt: "1% of jobs can never succeed, and each failure goes back in the queue. After 2 minutes, retries take 48% of the workers' time. What do you do?",
    options: [
      { text: "After 3 failed tries, park a job in a dead-letter queue, and watch it", why: "Retries fall to about 1.2% of the workers, and the bad jobs wait there for a person to fix and replay. Alert on its size, so someone does." },
      { text: "Drop a job the first time it fails, to keep the queue moving", why: "Jobs that hit a passing glitch are lost too, and nobody ever sees the broken ones." },
      { text: "Add workers until the retries no longer slow things down", why: "The poison jobs never succeed, so they keep coming back and soak up whatever you add." },
    ],
    answer: 0,
  },
  {
    id: "queues-sizing",
    lesson: "message-queues",
    step: "recap",
    level: 2,
    type: "choice",
    prompt: "Behind a queue, how many workers do you need?",
    options: ["Enough that the backlog from a spike drains in time", "Enough to keep up with the busiest second of the whole year", "Enough that the queue never holds a job"],
    answer: 0,
    why: "The queue absorbs the spike, so the workers only need to clear it soon enough: here they take 300 a second more than the 200 still arriving, so a 45,000-job backlog is gone about 2.5 minutes after the sale.",
  },
];
