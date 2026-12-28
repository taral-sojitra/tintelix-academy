import type { Question } from "@tintelix/schema";

export const recursionQuestions: Question[] = [
  {
    id: "rec-no-base",
    lesson: "dsa-recursion",
    step: "breaks",
    level: 1,
    type: "choice",
    prompt: "A factorial function calls itself on n − 1 but has no base case. What happens when it runs?",
    options: ["The stack grows until it overflows", "It returns 0 once n has gone below 0", "It stops after its first call"],
    answer: 0,
    why: "Nothing ever answers outright, so every call waits on one more call: the stack only grows, and a real program crashes.",
  },
  {
    id: "rec-fib-fix",
    lesson: "dsa-recursion",
    step: "memo",
    level: 2,
    type: "tradeoff",
    prompt: "fib(n), written straight from its definition, is far too slow for fib(40). What do you change?",
    options: [
      { text: "Keep a memo of answers already worked out", why: "Each fib(k) is then worked out once, and a repeat answers straight from the memo: fib(5) drops from 15 calls to 9." },
      { text: "Make the call stack bigger so it can go deeper", why: "The stack is only n deep; the time goes on repeating the same calls." },
      { text: "Call fib(n − 2) before fib(n − 1)", why: "The order of the two calls doesn't change how often each one repeats." },
    ],
    answer: 0,
  },
  {
    id: "rec-memo-calls",
    lesson: "dsa-recursion",
    step: "compare",
    level: 2,
    type: "number",
    prompt: "fib(n) = fib(n − 1) + fib(n − 2), with a memo checked at the start of each call. Counting every call, including those answered straight from the memo, how many calls does fib(40) make?",
    answer: 79,
    unit: "calls",
    trap: 331000000,
    why: "With the memo, fib(n) makes 2n − 1 calls: each fib(k) is worked out once, and its second asking answers straight from the memo.",
  },
];
