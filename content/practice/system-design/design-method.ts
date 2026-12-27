import type { Question } from "@tintelix/schema";

export const designMethodQuestions: Question[] = [
  {
    id: "method-peak-votes",
    lesson: "design-method",
    step: "numbers",
    level: 1,
    type: "number",
    prompt: "10 million viewers vote in a 5-minute window, and votes bunch up so the peak is twice the average. How many votes a second must the system take at peak?",
    answer: 66667,
    unit: "a second",
    trap: 33333,
    why: "10,000,000 ÷ 300 s ≈ 33,333 a second on average, and twice that at peak: about 66,667. The numbers show the trouble is a burst of writes, not storage: the whole show is about 1 GB.",
    model: { inputs: { phase: 2 }, output: "peakVoteRate" },
  },
  {
    id: "method-absorb-burst",
    lesson: "design-method",
    step: "deep-dive",
    level: 2,
    type: "tradeoff",
    prompt: "Votes arrive at up to 66,667 a second, but the database takes about 5,000 writes a second, and no vote may be lost. What's the fix?",
    options: [
      { text: "Accept each vote into a queue, and write votes in batches of 100", why: "Every vote is accepted as soon as it's safely queued, and the database sees about 667 writes a second, 13% busy." },
      { text: "Add more vote servers in front of the same database", why: "They all wait on the one database, which stays more than 13 times overloaded." },
      { text: "Count votes in each server's memory and write the totals once voting closes", why: "A server that crashes loses its votes, and no vote may be lost." },
    ],
    answer: 0,
  },
  {
    id: "method-seven-steps",
    lesson: "design-method",
    step: "wrap-up",
    level: 1,
    type: "order",
    prompt: "Put the steps of a design interview in order.",
    items: ["Ask what it must do, and how well", "Put numbers on it", "Write the API and the data", "Draw the simple design", "Deep-dive the part that breaks", "Name the weak spots and how to fix them"],
    why: "Each answer narrows the next question. Skip the numbers and you design for a load nobody wrote down; the simple design, checked against those numbers, shows which part needs the deep dive.",
  },
];
