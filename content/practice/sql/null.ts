import type { Question } from "@tintelix/schema";

export const nullQuestions: Question[] = [
  {
    id: "null-what",
    lesson: "sql-null",
    step: "unknown",
    level: 1,
    type: "choice",
    prompt: "A customer's city is NULL. What does that mean?",
    options: ["The city is unknown", "The city is an empty string", "The city is zero"],
    answer: 0,
    why: "NULL is a marker for a value that isn't known: not an empty string and not zero, which are values.",
  },
  {
    id: "null-or",
    lesson: "sql-null",
    step: "or-is-null",
    level: 2,
    type: "choice",
    prompt: "Of the 20 customers, 2 live in Mumbai and 4 have no city. Who does WHERE city <> 'Mumbai' OR city IS NULL leave out?",
    options: ["Only the two in Mumbai", "The two in Mumbai and the four with no city", "Nobody: every customer comes back"],
    answer: 0,
    why: "On its own, <> drops the four with no city too, since comparing NULL is unknown. OR city IS NULL asks for them back, so only Mumbai is left out.",
  },
  {
    id: "null-coalesce",
    lesson: "sql-null",
    step: "coalesce",
    level: 1,
    type: "choice",
    prompt: "What does COALESCE(city, 'Not given') show for a customer in Pune, and for one with no city?",
    options: ["Pune and Not given", "Not given, for both of them", "Pune, and a blank"],
    answer: 0,
    why: "COALESCE returns its first argument that isn't NULL: the city when there is one, and the words otherwise.",
  },
];
