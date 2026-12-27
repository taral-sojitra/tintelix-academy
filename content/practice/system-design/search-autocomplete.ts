import type { Question } from "@tintelix/schema";

export const searchAutocompleteQuestions: Question[] = [
  {
    id: "autocomplete-peak",
    lesson: "search-autocomplete",
    step: "the-ask",
    level: 2,
    type: "number",
    prompt: "50 million people a day each search 8 times, and each search sends about 6 suggestion requests. The peak is twice the average. How many requests a second at peak?",
    answer: 55556,
    unit: "a second",
    trap: 27778,
    why: "50,000,000 × 8 × 6 = 2.4 billion a day; ÷ 86,400 s ≈ 27,778 a second on average, and twice that at peak: about 55,556.",
    model: { inputs: {}, output: "suggestPeak" },
  },
  {
    id: "autocomplete-top-five",
    lesson: "search-autocomplete",
    step: "trie",
    level: 2,
    type: "choice",
    prompt: "Why does every node of the suggestion trie keep its own top five completions?",
    options: ["So a lookup reads five strings instead of sorting rows", "So the whole trie fits in less memory on each server", "So a new search shows up in the suggestions at once"],
    answer: 0,
    why: "The sorting is done once, when the trie is built. A lookup walks a few letters down and reads five strings: no sort, no scan.",
  },
  {
    id: "autocomplete-rebuild",
    lesson: "search-autocomplete",
    step: "rebuild",
    level: 2,
    type: "tradeoff",
    prompt: "Updating the top-five lists on every search would lock the trie constantly. How should the lists be kept current?",
    options: [
      { text: "Rebuild from a week of search logs, with an hourly pass for trends", why: "Serving never stops while a fresh trie is built and swapped in, and the hourly pass catches news breaking." },
      { text: "Update the lists on every search, and accept the locking it brings", why: "Constant locking slows tens of thousands of lookups a second, which must answer within about 100 ms." },
      { text: "Rebuild once a week from the logs, and nothing more", why: "It misses sudden trends: a breaking story wouldn't show up for days." },
    ],
    answer: 0,
  },
];
