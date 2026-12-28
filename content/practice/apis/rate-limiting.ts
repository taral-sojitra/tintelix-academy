import type { Question } from "@tintelix/schema";

export const apiRateLimitingQuestions: Question[] = [
  {
    id: "rl-retry-after",
    lesson: "api-rate-limiting",
    step: "too-fast",
    level: 2,
    type: "number",
    prompt: "The shop counts each key's requests in fixed 10-second windows, 5 per window. Just as a window opens, a key sends 6 requests at once, and the sixth is refused. How many seconds does its Retry-After say to wait?",
    answer: 10,
    unit: "s",
    trap: 2,
    why: "The five used up this window the moment it opened, so the sixth must wait for the next window, 10 seconds away. Retry before then and it's refused again.",
  },
  {
    id: "rl-quota-or-limit",
    lesson: "api-rate-limiting",
    step: "quota-not-limit",
    level: 2,
    type: "choice",
    prompt: "A request gets 429 with Retry-After: 50390. What's it telling the client?",
    options: ["The day's quota is used up: come back tomorrow", "The speed limit: wait about fifty seconds, then retry", "The server is down: retry straight away"],
    answer: 0,
    why: "50,390 seconds is about 14 hours. Both limits answer 429, so read Retry-After: seconds mean slow down, hours mean the quota is spent.",
  },
  {
    id: "rl-backoff",
    lesson: "api-rate-limiting",
    step: "backoff",
    level: 2,
    type: "tradeoff",
    prompt: "A request fails with no Retry-After, and many copies of the app are calling. How should each retry?",
    options: [
      { text: "Wait 1, 2, then 4 seconds, plus a random bit", why: "Waits grow, and the random bit stops every copy retrying at the same moment." },
      { text: "Retry straight away, again and again, until it works", why: "Every copy hammers a struggling API at once, which makes it worse for everyone." },
      { text: "Wait exactly one second every time", why: "It never lets up, and all the copies keep retrying in step." },
    ],
    answer: 0,
  },
];
