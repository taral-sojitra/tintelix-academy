import type { SqlLesson } from "@tintelix/schema";

/**
 * 20,000 page views, built from arithmetic on the row number so plans and counts match everywhere (LLD §13). Ids skip
 * every multiple of 7, as real ids do after deletes, so counting rows with OFFSET doesn't land on the same rows as
 * starting after an id.
 */
const PAGE_VIEWS = `CREATE TABLE page_views (id bigserial PRIMARY KEY, customer_id integer NOT NULL, page text NOT NULL, viewed_at timestamptz NOT NULL);
INSERT INTO page_views (id, customer_id, page, viewed_at)
SELECT g + (g - 1) / 6,
       1 + (g * 7919) % 20,
       (ARRAY['/', '/products', '/cart', '/checkout', '/orders'])[1 + (g * 31) % 5],
       timestamptz '2026-01-01' + (g * 397 % 300) * interval '1 day' + (g % 86400) * interval '1 second'
FROM generate_series(1, 20000) AS g;
ANALYZE page_views;`;


export const limitOffset: SqlLesson = {
  id: "sql-limit-offset",
  home: "sql",
  slug: "limit-offset",
  topic: "LIMIT, OFFSET and keyset paging",
  title: "The top five, then the next",
  promise: "Take the top few rows of a sorted result, and page through the rest.",
  minutes: 7,
  level: 1,
  setup: PAGE_VIEWS,
  app: { kind: "cards", url: "shop.tintelix.app/products?sort=price", title: "Cheapest first", fields: { title: "name", amount: "price" } },
  walk: [
    {
      id: "a-page",
      tag: "concept",
      title: "A page of results",
      body: "A shop page shows a few products at a time. **LIMIT** keeps the first rows of the result, and it runs last, after ORDER BY, so the sort decides which rows make the page.",
      tables: ["products"],
      summary: "The products table: 15 rows, more than one page shows at once.",
    },
    {
      id: "first-page",
      tag: "query",
      title: "The five cheapest",
      body: "Sort, then cut: `ORDER BY price, name` puts the cheapest first with ties in name order, and `LIMIT 5` keeps five.",
      sql: "SELECT name, price\nFROM products\nORDER BY price, name\nLIMIT 5",
      hl: [4],
      expect: { rows: 5, first: ["Notebook Pack", "249.00"] },
      summary: "5 rows: the notebook pack at 249, the skipping rope and the USB-C cable at 499, The Pragmatic Coder at 599 and the water bottle at 699.",
    },
    {
      id: "second-page",
      tag: "predict",
      title: "Page two with OFFSET",
      body: "**OFFSET 5** skips five rows before LIMIT starts counting. Page 3 at 10 a page would be `LIMIT 10 OFFSET 20`.",
      sql: "SELECT name, price\nFROM products\nORDER BY price, name\nLIMIT 5 OFFSET 5",
      hl: [4],
      expect: { rows: 5, first: ["Data at Scale", "899.00"] },
      predict: {
        ask: "Page one ended with the 699 water bottle. What comes first on page two?",
        options: ["Steel Water Bottle", "Data at Scale", "Spice Box"],
        answer: 1,
        of: "first",
        why: "The next price is 899, shared by Data at Scale and Spice Box; the name breaks the tie, and D comes before S.",
      },
      summary: "5 rows: Data at Scale and Spice Box at 899, the yoga mat at 1199, then the power bank and the table lamp at 1299.",
    },
    {
      id: "no-order",
      tag: "watch-out",
      title: "LIMIT without ORDER BY",
      body: "Without a sort, “the first five” means any five Postgres finds first. They look like a page, but they aren't the cheapest, and they can change from run to run.",
      sql: "SELECT name, price\nFROM products\nLIMIT 5",
      hl: [3],
      expect: { rows: 5 },
      summary: "5 products, the first five the scan met, starting with the 2499 earbuds: not the five cheapest.",
    },
    {
      id: "rows-shift",
      tag: "data-change",
      title: "A new row shifts every page",
      body: "A 99 sticker pack is added while someone reads page one. OFFSET counts rows, so everything after the new row moves down one, and page two now opens with the water bottle they've already seen.",
      change: "INSERT INTO products (name, category, price, stock) VALUES ('Sticker Pack', 'Books', 99, 500)",
      sql: "SELECT name, price\nFROM products\nORDER BY price, name\nLIMIT 5 OFFSET 5",
      hl: [4],
      expect: { rows: 5, first: ["Steel Water Bottle", "699.00"] },
      summary: "Page two now starts with the 699 water bottle, the last product of page one before the sticker pack arrived.",
    },
    {
      id: "deep-page",
      tag: "query",
      title: "A deep page reads everything it skips",
      body: "`page_views` has 20,000 rows, with gaps in the ids where rows were deleted. Page 1,001 at 10 a page is `OFFSET 10000`: Postgres walks past 10,000 rows in id order, only to throw them away.",
      sql: "SELECT id, page\nFROM page_views\nORDER BY id\nLIMIT 10 OFFSET 10000",
      hl: [4],
      expect: { rows: 10, read: 10010 },
      scene: { kind: "meter" },
      app: null,
      summary: "10 rows come back, ids 11,667 to 11,678, but Postgres read 10,010 rows to find them.",
    },
    {
      id: "keyset",
      tag: "pattern",
      title: "Keyset paging: start after the last row seen",
      body: "Remember the last id the page showed, 11,666 at the end of page 1,000, and ask for the rows after it. The index jumps straight there, so page 1,001 costs the same as page one, and a new row can't push one you've seen onto the next page. The sort key must be unique: to page by price, which has ties, start after a (price, id) pair.",
      sql: "SELECT id, page\nFROM page_views\nWHERE id > 11666\nORDER BY id\nLIMIT 10",
      hl: [3],
      expect: { rows: 10, read: 10 },
      scene: { kind: "meter" },
      app: null,
      summary: "The same 10 rows, ids 11,667 to 11,678, and Postgres read only those 10.",
    },
  ],
  syntax: {
    code: "SELECT name, price\nFROM products\nORDER BY price DESC, name\nLIMIT 5 OFFSET 5;",
    notes: [
      "`LIMIT n` keeps at most n rows.",
      "`OFFSET n` skips n rows first.",
      "Page p (counting from 1) of size n is `LIMIT n OFFSET (p − 1) × n`.",
    ],
  },
  mistake: "LIMIT without ORDER BY. You get some rows, not the top ones, and they can change from run to run. Deep pages have a cost too: OFFSET 100000 still reads the 100,000 rows it skips.",
  tasks: [
    {
      id: "top-three",
      prompt: "Show the **3 most expensive** products: **name** and **price**.",
      starter: "SELECT name, price\nFROM products\nORDER BY price DESC;",
      hint: "Add LIMIT 3 after the ORDER BY.",
      solution: "SELECT name, price\nFROM products\nORDER BY price DESC, name\nLIMIT 3;",
      ordered: true,
    },
    {
      id: "latest-five",
      prompt: "Show the **5 most recent** orders: **id**, **ordered_at** and **total**. For two on the same day, the higher id first. The starter gets the five oldest.",
      starter: "SELECT id, ordered_at, total\nFROM orders\nLIMIT 5;",
      hint: "LIMIT keeps the first rows, so sort newest first before it: ORDER BY ordered_at DESC, id DESC.",
      solution: "SELECT id, ordered_at, total\nFROM orders\nORDER BY ordered_at DESC, id DESC\nLIMIT 5;",
      ordered: true,
    },
    {
      id: "page-two",
      prompt: "The shop lists products 4 to a page, cheapest first (ties A to Z). Show **page 2**: **name** and **price**.",
      starter: "SELECT name, price\nFROM products\nORDER BY price, name\nLIMIT 4;",
      hint: "Page 2 skips the 4 rows of page 1: OFFSET 4.",
      solution: "SELECT name, price\nFROM products\nORDER BY price, name\nLIMIT 4 OFFSET 4;",
      ordered: true,
    },
    {
      id: "fourth-to-sixth",
      prompt: "Show the **4th, 5th and 6th** biggest orders by total: **id** and **total**, lower id first on a tie.",
      starter: "SELECT id, total\nFROM orders\nORDER BY total DESC, id\nLIMIT 6;",
      hint: "Skip the top 3 with OFFSET 3, then keep 3 with LIMIT 3.",
      solution: "SELECT id, total\nFROM orders\nORDER BY total DESC, id\nLIMIT 3 OFFSET 3;",
      ordered: true,
    },
    {
      id: "keyset",
      prompt: "Page views are listed 10 to a page by id, and the last page ended at id **500**. Show the **next 10**, **id** and **page**, by keyset paging: start after id 500 instead of counting with OFFSET.",
      starter: "SELECT id, page\nFROM page_views\nORDER BY id\nLIMIT 10;",
      hint: "Start after the last id seen: `WHERE id > 500`, then `ORDER BY id LIMIT 10`.",
      solution: "SELECT id, page\nFROM page_views\nWHERE id > 500\nORDER BY id\nLIMIT 10;",
      ordered: true,
    },
  ],
  buildsOn: ["sql-order-by"],
  cheatsheet: [
    { heading: "Top rows", text: ["`ORDER BY price DESC LIMIT 3` gives the three most expensive.", "LIMIT runs last, after ORDER BY."] },
    { heading: "Pages", text: ["`LIMIT 10 OFFSET 20` is page 3 at 10 a page.", "Page p of size n: `LIMIT n OFFSET (p − 1) × n`."] },
    { heading: "Keep it stable", text: ["Always sort before LIMIT, and add a tiebreaker so the cut lands in the same place every time."] },
    { heading: "Keyset paging", text: ["`WHERE id > last_seen ORDER BY id LIMIT 10` starts after the last row shown. With an index on the sort column it reads one page however deep you go, and new rows don't shift pages.", "The sort key must be unique. For a column with ties, add one: `WHERE (price, id) > (899, 11) ORDER BY price, id`.", "OFFSET 10000 reads the 10,000 rows it skips."] },
  ],
};
