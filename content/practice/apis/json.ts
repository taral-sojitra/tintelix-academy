import type { Question } from "@tintelix/schema";

export const jsonQuestions: Question[] = [
  {
    id: "js-quoted-price",
    lesson: "api-json",
    step: "quoted-number",
    level: 2,
    type: "choice",
    prompt: "A search sends {\"category\": \"Books\", \"max_price\": \"600\"}. What does the shop answer?",
    options: ["422: the JSON is valid, but 600 is text", "400: the JSON can't be read at all", "200: the shop reads the text as 600"],
    answer: 0,
    why: "Quotes make 600 the text \"600\". The JSON parses fine, so it isn't a 400; the shop reads it and refuses the type with 422.",
  },
  {
    id: "js-null-or-left-out",
    lesson: "api-json",
    step: "null-removes",
    level: 2,
    type: "choice",
    prompt: "In a merge patch, what's the difference between sending \"city\": null and leaving city out?",
    options: ["null clears the city; left out, it stays", "Both clear the city the same way", "null is refused; left out, it's cleared"],
    answer: 0,
    why: "null is a value of its own, meaning nothing here, so it clears the field. A field left out of a merge patch keeps its value.",
  },
  {
    id: "js-build-the-body",
    lesson: "api-json",
    step: "escape-quotes",
    level: 2,
    type: "tradeoff",
    prompt: "An app sends customers' names as typed, and some have quote marks in them. How should it build the request body?",
    options: [
      { text: "Let JSON.stringify write the JSON", why: "It gets every quote and escape right, whatever the name holds." },
      { text: "Join the strings by hand, adding \\\" where needed", why: "It works until someone types a character you forgot to escape: a 400 for that customer." },
      { text: "Swap the double quotes for single ones", why: "Single quotes aren't JSON: every one of those requests gets a 400." },
    ],
    answer: 0,
  },
];
