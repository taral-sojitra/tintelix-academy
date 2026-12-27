import type { Question } from "@tintelix/schema";

export const ragServingQuestions: Question[] = [
  {
    id: "rag-in-flight",
    lesson: "rag-serving",
    step: "it-breaks",
    level: 2,
    type: "number",
    prompt: "About 14 questions a second arrive, and each answer takes about 3 seconds to generate. How many answers are in progress at once?",
    answer: 42,
    unit: "answers",
    trap: 14,
    why: "By Little's Law, in progress = arrivals × time each: 14 × 3 = 42. One GPU per answer would mean 42 GPUs.",
    model: { inputs: { mode: 2 }, output: "inFlight" },
  },
  {
    id: "rag-fresh",
    lesson: "rag-serving",
    step: "fresh",
    level: 3,
    type: "tradeoff",
    prompt: "A bulk edit changes 500,000 documents, and the embedders handle 200 a second. How do you keep answers from quoting stale text?",
    options: [
      { text: "Re-embed from the database's change log, adding embedders before big edits", why: "Nothing depends on each app remembering. At 200 a second the edit leaves answers stale for about 42 minutes, so scale up ahead of it and watch the queue." },
      { text: "Ask every app that edits documents to re-embed the ones it changes", why: "One app that forgets leaves fluent, well-cited, wrong answers." },
      { text: "Rebuild the whole index from scratch every night", why: "Answers can be a day stale, and all 2 million documents are re-embedded for every night's handful of changes." },
    ],
    answer: 0,
  },
  {
    id: "rag-permissions",
    lesson: "rag-serving",
    step: "around",
    level: 2,
    type: "choice",
    prompt: "Some documents are restricted to certain people. Where must that be enforced?",
    options: ["Filter passages to what the asker may see before they reach the model", "Tell the model in its instructions not to quote restricted documents", "Check each finished answer for restricted text just before it's shown to them"],
    answer: 0,
    why: "A model will happily quote whatever it's given. Filtering at retrieval means a restricted passage never reaches it.",
  },
];
