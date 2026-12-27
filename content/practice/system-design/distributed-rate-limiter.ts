import type { Question } from "@tintelix/schema";

export const distributedRateLimiterQuestions: Question[] = [
  {
    id: "limiter-per-gateway",
    lesson: "distributed-rate-limiter",
    step: "it-breaks",
    level: 2,
    type: "number",
    prompt: "An API key may send 10 requests a second. Each of 20 gateways enforces that limit on its own, and round robin spreads requests evenly. A key sends 150 a second. How many a second get through?",
    answer: 150,
    unit: "a second",
    trap: 10,
    why: "Each gateway sees only 150 ÷ 20 = 7.5 a second, under its 10, so each lets them all through: 150 a second, 15 times the limit. A limit counted in each process multiplies by the number of processes.",
    model: { inputs: { mode: 1 }, output: "allowedRate" },
  },
  {
    id: "limiter-atomic",
    lesson: "distributed-rate-limiter",
    step: "shared-counter",
    level: 2,
    type: "choice",
    prompt: "Gateways share each key's counter in Redis: INCR it, and on the first request of a window set it to expire when the window ends. Why run both as one small Lua script?",
    options: ["So a counter is never left without its expiry", "So Redis keeps the counters in less memory", "So each check needs no network round trip"],
    answer: 0,
    why: "INCR alone is already atomic: each gateway gets its own count back, so none can slip past. The risk is the gap between the two commands: a gateway that dies after INCR but before setting the expiry leaves a counter that is never cleared. One script does both or neither.",
  },
  {
    id: "limiter-shard-down",
    lesson: "distributed-rate-limiter",
    step: "shard-down",
    level: 3,
    type: "tradeoff",
    prompt: "One of the four Redis shards holding the counters goes down. What should gateways do with requests for that shard's keys?",
    options: [
      { text: "Fail open for most keys, but closed for logins and payouts", why: "An outage of the limiter shouldn't become an outage of the API, but where the limit guards money or safety, refusing is the safer side." },
      { text: "Fail closed for every key, refusing all their requests", why: "A quarter of all keys would lose the API because the limiter is down." },
      { text: "Fail open for every key, including logins and password resets", why: "An attacker gets unlimited password guesses for as long as the shard is down." },
    ],
    answer: 0,
  },
];
