import type { Question } from "@tintelix/schema";

export const alterTableQuestions: Question[] = [
  {
    id: "alt-add-null",
    lesson: "sql-alter-table",
    step: "add-column",
    level: 1,
    type: "choice",
    prompt: "ALTER TABLE products ADD COLUMN discount numeric(5,2), with no default. What do the 15 products hold in it?",
    options: ["NULL", "0", "Nothing: the column only appears on new rows"],
    answer: 0,
    why: "The column appears on every row at once, and with no default each starts as NULL.",
  },
  {
    id: "alt-not-null",
    lesson: "sql-alter-table",
    step: "not-null-no-default",
    level: 2,
    type: "choice",
    prompt: "ALTER TABLE customers ADD COLUMN phone text NOT NULL is refused. Why?",
    options: ["The 20 customers would have NULL phones", "text columns can't be NOT NULL", "phone must be added before email"],
    answer: 0,
    why: "With no default, the rows already there would get NULL, which NOT NULL forbids, so the whole change is refused.",
  },
  {
    id: "alt-fill-order",
    lesson: "sql-alter-table",
    step: "fill-then-require",
    level: 2,
    type: "order",
    prompt: "No single default fits a new required column, tier. Put the steps in order.",
    items: ["ADD COLUMN tier, empty", "UPDATE every row with its tier", "ALTER COLUMN tier SET NOT NULL", "New rows must now give a tier"],
    why: "Add it empty so the old rows are allowed, fill each one, and only then make it required.",
  },
];
