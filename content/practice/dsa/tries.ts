import type { Question } from "@tintelix/schema";

export const triesQuestions: Question[] = [
  {
    id: "trie-walk-cost",
    lesson: "dsa-tries",
    step: "walk",
    level: 1,
    type: "choice",
    prompt: "Autocomplete with a trie: how many steps does walking down to the typed prefix take?",
    options: ["One per letter typed, however many words", "One per stored word that could match", "One per letter of every stored word"],
    answer: 0,
    why: "The walk follows one node per typed letter from the root; the number of words stored doesn't come into it.",
  },
  {
    id: "trie-missing-prefix",
    lesson: "dsa-tries",
    step: "missing",
    level: 1,
    type: "choice",
    prompt: "Typing cow, the walk finds c at the root but no o under it. What happens?",
    options: ["It stops: no word starts with cow", "It checks every word for cow instead", "It goes back and offers words under c"],
    answer: 0,
    why: "Every word starting with co would sit under that o, so its absence settles it after 2 steps, without touching a word.",
  },
  {
    id: "trie-or-set",
    lesson: "dsa-tries",
    step: "breaks",
    level: 2,
    type: "tradeoff",
    prompt: "You only ever ask whether a whole word is in a big dictionary, never how words begin. What do you store it in?",
    options: [
      { text: "A hash set", why: "Just as fast for whole words, and far smaller: a trie keeps a table of children in every node." },
      { text: "A trie", why: "Its memory pays off for questions about beginnings, which never come here." },
      { text: "A list, scanned from the start", why: "Every lookup reads the whole dictionary in the worst case." },
    ],
    answer: 0,
  },
];
