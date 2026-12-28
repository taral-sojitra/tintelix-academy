import type { Question } from "@tintelix/schema";

export const datesQuestions: Question[] = [
  {
    id: "dt-trunc",
    lesson: "sql-dates",
    step: "by-month",
    level: 1,
    type: "choice",
    prompt: "What does date_trunc('month', placed_at) give for an order placed on 29 March at 22:31?",
    options: ["1 March, 00:00", "29 March, 00:00", "March 2026, as text"],
    answer: 0,
    why: "date_trunc rounds a moment down to the start of its month, so every March order shares 1 March, 00:00, and one GROUP BY bucket.",
  },
  {
    id: "dt-equals-day",
    lesson: "sql-dates",
    step: "equals-a-day",
    level: 2,
    type: "choice",
    prompt: "Order 18 was placed on 31 March at 14:54. Why doesn't WHERE placed_at = '2026-03-31' find it?",
    options: ["The date means midnight, not the whole day", "Dates have to be written as 31/03/2026", "= can't compare a timestamp with a date"],
    answer: 0,
    why: "Compared with a timestamp, '2026-03-31' means midnight at the start of that day. Compare placed_at::date, or use a range.",
  },
  {
    id: "dt-days-since",
    lesson: "sql-dates",
    step: "days-since",
    level: 3,
    type: "number",
    prompt: "Say today is 1 November 2026. Customer 16 last ordered on 8 July 2026. What does date '2026-11-01' - max(ordered_at) give for them?",
    answer: 116,
    unit: "days",
    trap: 4,
    why: "A date minus a date is a whole number of days: 23 left in July, then 31, 30 and 31, and 1 November itself, 116 in all.",
  },
];
