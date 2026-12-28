import type { Lesson } from "@tintelix/schema";

export const sagaCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Saga",
    text: ["Each step commits in its own service; when a later step fails, compensations undo the done steps in reverse (release, then refund). {failedPerDay} failed orders a day is {compensationsPerDay} compensations in the example. Steps that can't be undone go last."],
  },
  {
    heading: "Orchestration or choreography",
    text: ["An orchestrator sends commands and keeps each saga's state: one place to see and change the flow. Choreography reacts to events: no central service, but {sagaEvents} events to trace for one failed order."],
  },
  {
    heading: "When the undo fails",
    text: ["Retry with backoff ({retryWindowSec} in the example) and an idempotency key, then hand it to a person. An outage of {outageMin} min at the provider leaves {parkedRefunds} refunds for a person."],
  },
];
