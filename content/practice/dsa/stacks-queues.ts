import type { Question } from "@tintelix/schema";

export const stacksQueuesQuestions: Question[] = [
  {
    id: "sq-left-open",
    lesson: "dsa-stacks-queues",
    step: "stack",
    level: 2,
    type: "choice",
    prompt: "Checking (( with a stack, no closer ever arrives to fail a match. What shows the brackets don't match?",
    options: ["Openers are still on the stack at the end", "The first bracket is an opener", "Two openers in a row never match"],
    answer: 0,
    why: "Every opener waits on the stack for its closer; anything still there at the end was never closed. Only an empty stack means they matched.",
  },
  {
    id: "sq-queue-front",
    lesson: "dsa-stacks-queues",
    step: "queue",
    level: 1,
    type: "choice",
    prompt: "Counting pings from the last 3000 ms, new pings join the back of a queue. Where do the too-old ones leave from?",
    options: ["The front, where the oldest always is", "The back, where the newest one has just arrived", "Anywhere: each ping is checked"],
    answer: 0,
    why: "Pings arrive in time order, so the oldest is always at the front: drop from there until the front is recent enough.",
  },
  {
    id: "sq-look-ahead",
    lesson: "dsa-stacks-queues",
    step: "compare",
    level: 3,
    type: "number",
    prompt: "8 days: seven cooling days, then 99. How many comparisons does looking ahead from every day take?",
    answer: 28,
    unit: "comparisons",
    trap: 64,
    why: "The first day looks at the 7 after it, the next at 6, and so on: 7 + 6 + 5 + 4 + 3 + 2 + 1 = 28. The last day has nothing to look at.",
  },
];
