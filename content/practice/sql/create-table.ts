import type { Question } from "@tintelix/schema";

export const createTableQuestions: Question[] = [
  {
    id: "ct-text-dates",
    lesson: "sql-create-table",
    step: "text-dates",
    level: 2,
    type: "choice",
    prompt: "Three dates are kept as text: '2026-10-01', '2026-9-15' and '2026-12-1'. Which sorts last with ORDER BY?",
    options: ["2026-9-15", "2026-12-1", "2026-10-01"],
    answer: 0,
    why: "Text compares character by character. After '2026-', the 9 beats the 1s, so September sorts last. As dates, they'd sort by time.",
  },
  {
    id: "ct-wrong-type",
    lesson: "sql-create-table",
    step: "wrong-type",
    level: 1,
    type: "choice",
    prompt: "percent_off is an integer. What happens to INSERT INTO coupons (code, percent_off) VALUES ('HALF', 'fifty')?",
    options: ["The whole row is refused", "percent_off is stored as NULL", "'fifty' is stored as text"],
    answer: 0,
    why: "A column's type is its first rule: 'fifty' isn't an integer, so Postgres turns the row away.",
  },
  {
    id: "ct-serial",
    lesson: "sql-create-table",
    step: "serial",
    level: 1,
    type: "choice",
    prompt: "A new table has id serial PRIMARY KEY, and an INSERT adds two rows without giving an id. What ids do they get?",
    options: ["1 and 2, counting up by itself", "Both NULL, until you set them yourself", "None: the INSERT fails, as id is a key"],
    answer: 0,
    why: "serial counts up by itself: leave id out and each row gets the next number.",
  },
];
