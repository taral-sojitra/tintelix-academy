import type { Question } from "@tintelix/schema";

export const urlShortenerQuestions: Question[] = [
  {
    id: "shortener-clicks",
    lesson: "url-shortener",
    step: "the-ask",
    level: 1,
    type: "number",
    prompt: "A link shortener makes 30 million new links a day, and each is opened about 40 times. About how many clicks a second is that?",
    answer: 13889,
    unit: "a second",
    trap: 347,
    why: "30,000,000 × 40 = 1.2 billion clicks a day, and ÷ 86,400 s ≈ 13,889 a second, against only 347 new links a second. Far more reads than writes shapes the design.",
    model: { inputs: {}, output: "readRate" },
  },
  {
    id: "shortener-counter",
    lesson: "url-shortener",
    step: "short-codes",
    level: 2,
    type: "choice",
    prompt: "Why give each new link the next number from a counter, written in base 62, rather than a random 7-character code?",
    options: ["Counter numbers never repeat, so codes never clash", "Base 62 makes the codes impossible to guess", "Random codes don't fit in 7 characters at all"],
    answer: 0,
    why: "Random codes can clash, so every new link would have to check first. Counting up can't repeat. It does make codes easy to guess in order, which a fixed secret scrambling can hide.",
  },
  {
    id: "shortener-redirect",
    lesson: "url-shortener",
    step: "wrap-up",
    level: 2,
    type: "tradeoff",
    prompt: "The shortener shows owners how often each link is opened, and lets them change or expire it. Should it answer a click with a 301 (moved permanently) or a 302 redirect?",
    options: [
      { text: "302, so every click comes through", why: "More load, but you can count clicks and change or expire links. Most shorteners choose it." },
      { text: "301, so browsers remember it and repeat clicks never reach you", why: "It saves about 4,167 requests a second, but you lose those clicks from your counts and can't change or expire a link once browsers have kept it." },
      { text: "200 with a page that holds the long link for people to click", why: "Every visit costs an extra page and an extra click, and browsers won't go on to the long link by themselves." },
    ],
    answer: 0,
  },
];
