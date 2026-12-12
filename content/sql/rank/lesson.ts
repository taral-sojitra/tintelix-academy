import type { SqlLesson } from "@tintelix/schema";

/** Order lines per product, the "sales" the lesson ranks: three products tie at 13. */
const SALES = "WITH sales AS (\n  SELECT p.name, count(*) AS lines\n  FROM products p\n  JOIN order_items i ON i.product_id = p.id\n  GROUP BY p.id, p.name\n)\n";

const BEST = { kind: "report", url: "admin.tintelix.app/reports/best-sellers", title: "Best sellers, by order lines", fields: { title: "name", amount: "lines" }, unit: "number" } as const;

/** Lesson 26: ties on sales — ROW_NUMBER splits them, RANK shares and skips, DENSE_RANK shares without gaps (HLD's SQL expansion). */
export const rank: SqlLesson = {
  id: "sql-rank",
  home: "sql",
  slug: "rank",
  topic: "RANK and DENSE_RANK",
  title: "Who's tied for first?",
  promise: "Rank rows so that ties share a place, and choose whether the next place skips ahead or carries on.",
  minutes: 8,
  level: 3,
  app: BEST,
  walk: [
    {
      id: "ties",
      tag: "concept",
      title: "Three products tie for first",
      body: "Rank products by how many order lines they're on, and three tie at 13. **row_number** must still give them 1, 2 and 3; **rank** gives all three 1, and **dense_rank** does too but doesn't skip the next number.",
      tables: ["order_items"],
      summary: "The order_items table: 150 lines, each naming one product.",
    },
    {
      id: "lines",
      tag: "query",
      title: "Order lines per product",
      body: "Count each product's lines. Cotton Bedsheet, Skipping Rope and USB-C Cable are on 13 each.",
      sql: "SELECT p.name, count(*) AS lines\nFROM products p\nJOIN order_items i ON i.product_id = p.id\nGROUP BY p.id, p.name\nORDER BY lines DESC, p.name",
      expect: { rows: 15, first: ["Cotton Bedsheet", 13] },
      summary: "15 rows: three products on 13 lines, two on 12, two on 11, three on 10, and the rest below.",
    },
    {
      id: "split",
      tag: "watch-out",
      title: "row_number breaks the tie arbitrarily",
      body: "row_number gives the three tied products 1, 2 and 3 in an order Postgres picks, which can change from run to run. A podium shouldn't depend on that.",
      sql: SALES + "SELECT name, lines,\n       row_number() OVER (ORDER BY lines DESC) AS place\nFROM sales\nORDER BY place",
      hl: [8],
      expect: { rows: 15 },
      app: null,
      summary: "15 rows numbered 1 to 15, the three tied products in whichever order Postgres chose.",
    },
    {
      id: "rank",
      tag: "query",
      title: "rank: ties share a place, then it skips",
      body: "All three get 1, and the next product gets 4, because three places are used. Dumbbell Pair and Spice Box, tied at 12, both get 4.",
      sql: SALES + "SELECT name, lines,\n       rank() OVER (ORDER BY lines DESC) AS place\nFROM sales\nORDER BY place, name",
      hl: [8],
      expect: { rows: 15, first: ["Cotton Bedsheet", 13, 1] },
      summary: "15 rows: 1, 1, 1, then 4, 4, then 6, 6, then 8, 8, 8, and on to 15 for The Pragmatic Coder.",
    },
    {
      id: "dense",
      tag: "predict",
      title: "dense_rank: ties share, nothing skipped",
      body: "Same ties, but the next place is always the next number.",
      sql: SALES + "SELECT name, lines,\n       dense_rank() OVER (ORDER BY lines DESC) AS place\nFROM sales\nORDER BY place, name",
      hl: [8],
      expect: { rows: 15, first: ["Cotton Bedsheet", 13, 1] },
      predict: {
        ask: "rank put Dumbbell Pair 4th. What does dense_rank give it?",
        options: ["2", "4", "5"],
        answer: 0,
        of: "free",
        why: "dense_rank never skips: after the three products sharing 1 comes 2.",
      },
      summary: "15 rows: 1, 1, 1, then 2, 2, then 3, 3, and on to 9 for The Pragmatic Coder.",
    },
    {
      id: "top-three",
      tag: "pattern",
      title: "A top three that keeps its ties",
      body: "Rank in a WITH step and keep `place <= 3`. With dense_rank, every product tied at the top three counts comes along: 7 products. With rank, it would stop at the three tied for first.",
      sql: "WITH sales AS (\n  SELECT p.name, count(*) AS lines\n  FROM products p\n  JOIN order_items i ON i.product_id = p.id\n  GROUP BY p.id, p.name\n),\nranked AS (\n  SELECT name, lines, dense_rank() OVER (ORDER BY lines DESC) AS place\n  FROM sales\n)\nSELECT name, lines\nFROM ranked\nWHERE place <= 3\nORDER BY place, name",
      hl: [8, 13],
      expect: { rows: 7, first: ["Cotton Bedsheet", 13] },
      summary: "7 products: the three on 13 lines, the two on 12 and the two on 11.",
    },
  ],
  syntax: {
    code: "SELECT name, price,\n       rank()       OVER (ORDER BY price DESC) AS rank,\n       dense_rank() OVER (ORDER BY price DESC) AS dense\nFROM products;",
    notes: [
      "row_number: 1, 2, 3, even for ties, in an order you can't count on.",
      "rank: ties share; the next place skips (1, 1, 3).",
      "dense_rank: ties share; nothing skipped (1, 1, 2).",
    ],
  },
  mistake: "Using row_number for a leaderboard. Tied rows get different numbers in an order Postgres picks, so one of two equal products is ranked below the other for no reason. Use rank or dense_rank when ties should share a place.",
  tasks: [
    {
      id: "rank-ties",
      prompt: "Rank every product by price, dearest first, as `price_rank`, so that tied prices **share** a rank and the next rank skips, as in a race: 1, 1, 3. Show **name**, **price** and `price_rank`. The starter's row_number gives tied prices different numbers.",
      starter: "SELECT name, price,\n  row_number() OVER (ORDER BY price DESC) AS price_rank\nFROM products;",
      hint: "rank() gives tied rows the same number and skips the next one.",
      solution: "SELECT name, price,\n  rank() OVER (ORDER BY price DESC) AS price_rank\nFROM products;",
      ordered: false,
      namedColumns: ["name", "price", "price_rank"],
    },
    {
      id: "top-two-counts",
      prompt: "Which products are on one of the **two** highest numbers of order lines, ties included? Show **name** and `lines`.",
      starter: "SELECT p.name, count(*) AS lines\nFROM products p\nJOIN order_items i ON i.product_id = p.id\nGROUP BY p.id, p.name;",
      hint: "Put the starter in a WITH step, dense_rank its lines, highest first, and keep the rows ranked 2 or better.",
      solution: "WITH sales AS (\n  SELECT p.name, count(*) AS lines\n  FROM products p\n  JOIN order_items i ON i.product_id = p.id\n  GROUP BY p.id, p.name\n),\nranked AS (\n  SELECT name, lines, dense_rank() OVER (ORDER BY lines DESC) AS place\n  FROM sales\n)\nSELECT name, lines\nFROM ranked\nWHERE place <= 2;",
      ordered: false,
      namedColumns: ["name", "lines"],
    },
    {
      id: "category-rank",
      prompt: "Rank each product within its **category** by how many order lines it's on, most first, as `place`: ties share a place and the next place skips. Show **name**, **category**, `lines` and `place`.",
      starter: "SELECT p.name, p.category, count(*) AS lines\nFROM products p\nJOIN order_items i ON i.product_id = p.id\nGROUP BY p.id, p.name, p.category;",
      hint: "Put the starter in a WITH step, then rank() OVER (PARTITION BY category ORDER BY lines DESC).",
      solution: "WITH sales AS (\n  SELECT p.name, p.category, count(*) AS lines\n  FROM products p\n  JOIN order_items i ON i.product_id = p.id\n  GROUP BY p.id, p.name, p.category\n)\nSELECT name, category, lines,\n       rank() OVER (PARTITION BY category ORDER BY lines DESC) AS place\nFROM sales;",
      ordered: false,
      namedColumns: ["name", "category", "lines", "place"],
    },
  ],
  buildsOn: ["sql-row-number"],
  cheatsheet: [
    { heading: "Three ways to number", text: ["`row_number()`: 1, 2, 3, ties split arbitrarily.", "`rank()`: 1, 1, 3. `dense_rank()`: 1, 1, 2."] },
    { heading: "Top N with ties", text: ["Rank in a WITH step, then `WHERE place <= N`.", "dense_rank keeps every product tied at the top N values."] },
  ],
};
