import type { Question } from "@tintelix/schema";

export const grepQuestions: Question[] = [
  {
    id: "grep-case",
    lesson: "linux-grep",
    step: "ignore-case",
    level: 1,
    type: "choice",
    prompt: "The shop's error log writes ERROR in capitals. What does grep error /var/log/shop/error.log print?",
    options: ["Nothing: case must match exactly", "The three lines with ERROR in them", "Every line of the log, all four"],
    answer: 0,
    why: "grep is exact about case, so error and ERROR are different patterns. With -i, error matches the three ERROR lines.",
  },
  {
    id: "grep-quote",
    lesson: "linux-grep",
    step: "quote-spaces",
    level: 2,
    type: "choice",
    prompt: "You want the lines of the error log with payment provider in them. Which command?",
    options: ["grep 'payment provider' /var/log/shop/error.log", "grep payment provider /var/log/shop/error.log", "grep payment /var/log/shop/error.log"],
    answer: 0,
    why: "Quoted, the two words reach grep as one pattern. Unquoted, grep takes payment as the pattern and provider as a file. grep payment alone also prints the WARN line about retrying, which has no payment provider in it.",
  },
  {
    id: "grep-either",
    lesson: "linux-grep",
    step: "either",
    level: 2,
    type: "tradeoff",
    prompt: "You need the requests in the access log that got 404 or 500. Which way?",
    options: [
      { text: "One grep -E '404|500' on the log", why: "One pass finds both, in the order they came, and the quotes keep the | away from the shell." },
      { text: "grep 404, then grep 500, and put the lists together", why: "It works, but takes two passes and loses the order the requests came in." },
      { text: "grep -E 404|500 on the log, without quotes", why: "The shell reads the | as a pipe and tries to run a command called 500." },
    ],
    answer: 0,
  },
];
