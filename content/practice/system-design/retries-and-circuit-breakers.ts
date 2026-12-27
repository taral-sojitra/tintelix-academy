import type { Question } from "@tintelix/schema";

export const retriesAndCircuitBreakersQuestions: Question[] = [
  {
    id: "retries-timeout-budget",
    lesson: "retries-and-circuit-breakers",
    step: "timeout-budget",
    level: 2,
    type: "choice",
    prompt: "The gateway gives the order service 800 ms. It spends 50 ms itself, then calls pricing and then tax, whose timeout is 250 ms. Which timeout for pricing fits?",
    options: ["400 ms: 700 ms in all, leaving 100 ms spare", "600 ms, so a slow pricing call is never cut off", "No timeout: wait for pricing to finish"],
    answer: 0,
    why: "Each timeout must fit inside what its caller has left: 50 + 400 + 250 = 700 ms of the 800. At 600 ms the total passes 800, and with no timeout a slow call holds a thread forever.",
  },
  {
    id: "retries-storm",
    lesson: "retries-and-circuit-breakers",
    step: "retry-storm",
    level: 2,
    type: "number",
    prompt: "Pricing slows down, and now every call times out. The order service sends 500 calls a second and makes up to 3 attempts at each (the first try and 2 retries). How many calls a second is pricing offered?",
    answer: 1500,
    unit: "a second",
    trap: 500,
    why: "Every call fails, so every one is tried 3 times: 500 × 3 = 1,500 a second, three times the load on a service that's already struggling.",
    model: { inputs: { mode: 1 }, output: "offered" },
  },
  {
    id: "retries-layers",
    lesson: "retries-and-circuit-breakers",
    step: "breaker",
    level: 3,
    type: "order",
    prompt: "Put the layers around a call to pricing in order, from the outside in.",
    items: ["Retries, with backoff and jitter", "The circuit breaker", "The timeout", "The call to pricing"],
    why: "Retries go outside the breaker, so an open breaker stops them at once; the timeout goes inside it, so each slow call counts as a failure the breaker can see.",
  },
];
