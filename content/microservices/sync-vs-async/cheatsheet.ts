import type { Lesson } from "@tintelix/schema";

export const syncAsyncCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Synchronous",
    text: ["The caller waits for the answer. Times add up ({syncMs} for the example checkout) and availabilities multiply ({syncAvail} for four services). Use it when you need the answer to go on: payment, stock."],
  },
  {
    heading: "Asynchronous",
    text: ["The caller publishes an event to a broker and moves on ({asyncMs}). Readers take it at their own pace: an outage of {downMin} {downMin:minute|minutes} left {backlog} messages waiting and lost none. Use it for things that only need to know: email, points, analytics."],
  },
  {
    heading: "The cost of async",
    text: ["Readers are a little behind, may see a message twice (make them idempotent), and one request is harder to follow across services (tracing, lesson 19)."],
  },
];
