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
    type: "choice",
    prompt: "For each day, find how many days until a warmer one. Seven days keep getting cooler, then day 8 is 99. Counting each push and each pop as a step, how many steps does a monotonic stack take?",
    options: ["15", "16", "28"],
    answer: 0,
    why: "Each of the 8 days is pushed once, and 99 pops the 7 cooler days still waiting: 8 + 7 = 15. 99 itself is never popped, so it isn't 16; looking ahead from every day would take 28 comparisons.",
  },
];
