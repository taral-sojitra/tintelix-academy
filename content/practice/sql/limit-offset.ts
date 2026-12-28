import type { Question } from "@tintelix/schema";

export const limitOffsetQuestions: Question[] = [
  {
    id: "lo-no-order",
    lesson: "sql-limit-offset",
    step: "no-order",
    level: 1,
    type: "choice",
    prompt: "SELECT name, price FROM products LIMIT 5 has no ORDER BY. Which five products come back?",
    options: ["Whichever five Postgres meets first", "The five cheapest, as price is listed", "The five products added most recently"],
    answer: 0,
    why: "Without a sort, the first five are any five Postgres finds first. They aren't the cheapest, and they can change from run to run.",
  },
  {
    id: "lo-rows-shift",
    lesson: "sql-limit-offset",
    step: "rows-shift",
    level: 2,
    type: "choice",
    prompt: "Someone reads page one of the products, cheapest first, 5 to a page. Then a 99 sticker pack, cheaper than anything on page one, is added. What does page two, with OFFSET 5, start with?",
    options: ["The last product they saw on page one", "What was sixth before, unchanged by the new row", "The new, cheaper product"],
    answer: 0,
    why: "OFFSET counts rows. The new product lands near the top and pushes everything down one, so page two opens with page one's last product.",
  },
  {
    id: "lo-deep-read",
    lesson: "sql-limit-offset",
    step: "deep-page",
    level: 2,
    type: "number",
    prompt: "page_views is listed 10 to a page by id, and page 1,001 is LIMIT 10 OFFSET 10000. How many rows does Postgres read to answer it?",
    answer: 10010,
    unit: "rows",
    trap: 10,
    why: "OFFSET doesn't jump ahead: Postgres walks through the 10,000 rows it skips, then reads the 10 it returns.",
  },
];
