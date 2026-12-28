import type { Question } from "@tintelix/schema";

export const cqrsQuestions: Question[] = [
  {
    id: "cqrs-join-work",
    lesson: "ms-cqrs",
    step: "one-model",
    level: 2,
    type: "number",
    prompt: "The My orders page gets 9,000 views a minute, and each view runs a 40 ms four-table join. How many seconds of database work is that every minute?",
    answer: 360,
    unit: "s",
    trap: 225,
    why: "9,000 × 0.04 s = 360 s of work every 60 s: about 6 cores busy with one join, on the database that also takes the writes.",
    model: { inputs: { mode: 0, viewsPerMin: 9000 }, output: "joinSec" },
  },
  {
    id: "cqrs-command",
    lesson: "ms-cqrs",
    step: "split",
    level: 1,
    type: "choice",
    prompt: "Which of these is a command, sent to the write model?",
    options: ["PlaceOrder", "GetMyOrders", "CountOrdersToday"],
    answer: 0,
    why: "A command changes state and returns little. The other two are queries: they return data, change nothing, and go to a read model.",
  },
  {
    id: "cqrs-own-writes",
    lesson: "ms-cqrs",
    step: "your-writes",
    level: 2,
    type: "choice",
    prompt: "The read model lags 500 ms. How does the page show shoppers the order they just placed?",
    options: ["It shows the saved order from PlaceOrder's answer", "It makes the projector apply events faster", "It hides My orders for two seconds after each order"],
    answer: 0,
    why: "Only the person who just wrote needs to see it at once. The page merges the order from the write side's answer until the read model has it.",
  },
];
