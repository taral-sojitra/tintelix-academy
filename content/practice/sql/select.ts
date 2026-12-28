import type { Question } from "@tintelix/schema";

export const selectQuestions: Question[] = [
  {
    id: "sel-order",
    lesson: "sql-select",
    step: "two-columns",
    level: 1,
    type: "order",
    prompt: "Put what happens with SELECT name, category FROM products in order.",
    items: ["FROM starts with every column of every product", "SELECT keeps only name and category", "The 15 rows go back to the app"],
    why: "FROM runs first and starts with the whole table; SELECT then keeps the columns you named, and those rows are sent back.",
  },
  {
    id: "sel-as",
    lesson: "sql-select",
    step: "rename",
    level: 1,
    type: "choice",
    prompt: "After SELECT name AS product FROM products, what is that column called in the products table itself?",
    options: ["Still name", "product, from now on", "Both name and product"],
    answer: 0,
    why: "AS names the column in this result only; the table keeps its own names.",
  },
  {
    id: "sel-star-change",
    lesson: "sql-select",
    step: "new-column",
    level: 2,
    type: "choice",
    prompt: "Someone adds a rating column to products. What happens to a page's SELECT * FROM products?",
    options: ["It returns rating too, a sixth column", "It's unchanged until the page asks for rating", "It fails until the page is updated"],
    answer: 0,
    why: "* means every column there is now, so every SELECT * in the app returns rating as well, whether the page wants it or not.",
  },
];
