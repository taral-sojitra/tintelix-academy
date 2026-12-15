import type { SqlLesson } from "@tintelix/schema";

/** A report saved as a materialized view, then an order placed after it was built, so it starts out behind. */
const STALE_REPORT = `CREATE MATERIALIZED VIEW category_sales AS
SELECT p.category, sum(i.quantity) AS units, sum(i.quantity * i.unit_price) AS sales
FROM order_items i JOIN products p ON p.id = i.product_id
GROUP BY p.category;
WITH placed AS (
  INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (4, DATE '2026-10-29', 'placed', 2499) RETURNING id
)
INSERT INTO order_items (order_id, product_id, quantity, unit_price) SELECT id, 1, 1, 2499 FROM placed;`;

const CUSTOMER_TOTALS = "CREATE VIEW customer_totals AS\nSELECT c.name, count(o.id) AS orders, coalesce(sum(o.total), 0) AS spent\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name";
const MONTHLY_SALES = "CREATE MATERIALIZED VIEW monthly_sales AS\nSELECT date_trunc('month', ordered_at)::date AS month, count(*) AS orders, sum(total) AS sales\nFROM orders\nGROUP BY 1";
const COPY_AGAINST_NOW = "SELECT (SELECT orders FROM monthly_sales WHERE month = DATE '2026-10-01') AS in_the_copy,\n       (SELECT count(*) FROM orders WHERE ordered_at >= DATE '2026-10-01') AS orders_now";
/** The view or materialized view's rows, each with what kind of relation it is, so a table with the same rows is turned away. */
const rowsAndKind = (name: string, cols: string) =>
  `SELECT ${cols.split(", ").map((c) => `v.${c}`).join(", ")}, CASE r.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' ELSE 'table' END AS relation_kind\nFROM ${name} v, pg_class r\nWHERE r.relname = '${name}'`;

export const views: SqlLesson = {
  id: "sql-views",
  home: "sql",
  slug: "views",
  topic: "Views and materialized views",
  title: "Save a query, or save its answer",
  promise: "Name a query with a view so everyone uses the same one, and save a slow report's answer in a materialized view that REFRESH brings up to date.",
  minutes: 11,
  level: 2,
  setup: STALE_REPORT,
  walk: [
    {
      id: "same-join",
      tag: "concept",
      title: "The same join, written again and again",
      body: "The customer page, the admin list and the weekly email all want each customer's order count and total spent. Each one writes the same join and GROUP BY over orders, and the day one of them forgets the customers with no orders, the numbers stop agreeing.",
      tables: ["orders"],
      summary: "orders: 61 rows, the source of every customer's totals.",
    },
    {
      id: "create-view",
      tag: "data-change",
      title: "CREATE VIEW saves the query under a name",
      body: "**CREATE VIEW** names the query. After that, customer_totals reads like a table: select from it, filter it, sort it. Everyone who reads it gets the same definition.",
      change: CUSTOMER_TOTALS,
      sql: "SELECT name, orders, spent\nFROM customer_totals\nORDER BY spent DESC\nLIMIT 3",
      expect: { rows: 3, first: ["Kabir Mehta", 7, "56321.00"] },
      app: null,
      summary: "3 rows: the top spenders, Kabir Mehta first with 7 orders and ₹56,321.",
    },
    {
      id: "view-plan",
      tag: "query",
      title: "A view keeps no rows: its query runs every time",
      body: "A view stores no data. When you read it, Postgres puts the view's query in its place, so the plan still scans orders and customers, joins and groups them. A view saves writing the query out, not running it.",
      sql: "SELECT name, spent\nFROM customer_totals\nWHERE name = 'Kabir Mehta'",
      expect: { rows: 1, first: ["Kabir Mehta", "56321.00"], plan: "Hash Join" },
      scene: { kind: "plan", analyze: false },
      app: null,
      summary: "One row for Kabir; the plan joins orders and customers underneath.",
    },
    {
      id: "view-is-live",
      tag: "predict",
      title: "A new order, then read the view",
      body: "Kabir places another order, for ₹1,000.",
      change: "INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (3, DATE '2026-10-30', 'placed', 1000)",
      sql: "SELECT orders, spent\nFROM customer_totals\nWHERE name = 'Kabir Mehta'",
      expect: { rows: 1, first: [8, "57321.00"] },
      app: null,
      predict: {
        ask: "How many orders does the view show for Kabir now?",
        options: ["7", "8"],
        answer: 1,
        of: "first",
        why: "The view runs its query when it's read, so the new order is counted at once: 8 orders, ₹57,321.",
      },
      summary: "One row: 8 orders and ₹57,321, the new order included.",
    },
    {
      id: "materialize",
      tag: "data-change",
      title: "CREATE MATERIALIZED VIEW saves the answer",
      body: "A monthly sales report reads every order to add up each month. **CREATE MATERIALIZED VIEW** runs the query once and stores its rows, like a table. Reading the report then reads those 10 stored rows.",
      change: MONTHLY_SALES,
      sql: "SELECT month, orders, sales\nFROM monthly_sales\nORDER BY month DESC",
      expect: { rows: 10, first: ["2026-10-01", 10, "32733.00"] },
      app: null,
      summary: "10 rows, one per month; October has 10 orders.",
    },
    {
      id: "stale",
      tag: "watch-out",
      title: "The stored answer doesn't see new orders",
      body: "Another order comes in on 31 October. The materialized view was saved before it, so it still says 10 orders for October while there are 11. A stored answer is only as new as the last time it was made.",
      change: "INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (6, DATE '2026-10-31', 'placed', 1500)",
      sql: COPY_AGAINST_NOW,
      expect: { rows: 1, first: [10, 11] },
      app: null,
      summary: "One row: the copy says 10 October orders; there are 11.",
    },
    {
      id: "refresh",
      tag: "data-change",
      title: "REFRESH makes the answer again",
      body: "**REFRESH MATERIALIZED VIEW** runs the query again and replaces the stored rows. A plain REFRESH locks the view while it runs, so readers wait. **REFRESH … CONCURRENTLY** lets them keep reading the old rows meanwhile, but it needs a unique index on the view.",
      change: "REFRESH MATERIALIZED VIEW monthly_sales",
      sql: COPY_AGAINST_NOW,
      expect: { rows: 1, first: [11, 11] },
      app: null,
      summary: "One row: 11 and 11. The copy is up to date again.",
    },
    {
      id: "the-long-way",
      tag: "query",
      title: "The report the long way: every order, every time",
      body: "Without the stored copy, each read of the report runs the query: it reads every order and groups them by month.",
      sql: "SELECT date_trunc('month', ordered_at)::date AS month, sum(total) AS sales\nFROM orders\nGROUP BY 1\nORDER BY 1",
      expect: { rows: 10, read: 63 },
      scene: { kind: "meter" },
      app: null,
      summary: "10 rows, after reading all 63 orders.",
    },
    {
      id: "worth-it",
      tag: "pattern",
      title: "When a stored copy is worth it",
      body: "Reading the materialized view reads its 10 stored rows. That's the trade: a materialized view pays off when a slow query is read far more often than its data changes, and being a little behind is fine, like a dashboard refreshed every hour. When every read must be up to the second, like stock left, use a plain view or the query itself.",
      sql: "SELECT month, sales\nFROM monthly_sales\nORDER BY month",
      expect: { rows: 10, read: 10 },
      scene: { kind: "meter" },
      app: null,
      summary: "10 rows, reading only the 10 stored rows.",
    },
  ],
  syntax: {
    code: "CREATE VIEW customer_totals AS\nSELECT …;                                   -- saves the query\n\nCREATE MATERIALIZED VIEW monthly_sales AS\nSELECT …;                                   -- saves the answer\n\nREFRESH MATERIALIZED VIEW monthly_sales;    -- runs it again",
    notes: [
      "A view stores no rows: its query runs each time it's read, so it's always current.",
      "A materialized view stores its rows: fast to read, but behind until REFRESH.",
      "REFRESH … CONCURRENTLY keeps readers going, and needs a unique index on the view.",
    ],
  },
  mistake: "Expecting a materialized view to keep up by itself. It shows its rows as they were when it was built or last refreshed; new orders don't appear until REFRESH. Use a plain view when reads must be current.",
  tasks: [
    {
      id: "product-units",
      kind: "define",
      prompt: "Save a query as a view named **product_units**: each product's **name** and the **units** sold (the sum of quantity), for the products that have sold. The starter is the query on its own.",
      starter: "SELECT p.name, sum(i.quantity) AS units\nFROM products p\nJOIN order_items i ON i.product_id = p.id\nGROUP BY p.name;",
      hint: "Put CREATE VIEW product_units AS in front of the query.",
      solution: "CREATE VIEW product_units AS\nSELECT p.name, sum(i.quantity) AS units\nFROM products p\nJOIN order_items i ON i.product_id = p.id\nGROUP BY p.name;",
      ordered: false,
      verify: rowsAndKind("product_units", "name, units"),
    },
    {
      id: "refresh-report",
      kind: "change",
      prompt: "**category_sales** is a materialized view that was built before the last order came in, so its Electronics numbers are behind. Bring it up to date. The starter only reads it.",
      starter: "SELECT category, units, sales\nFROM category_sales;",
      hint: "REFRESH MATERIALIZED VIEW category_sales;",
      solution: "REFRESH MATERIALIZED VIEW category_sales;",
      ordered: false,
      verify: "SELECT category, units, sales FROM category_sales",
    },
    {
      id: "top-spenders",
      kind: "define",
      prompt: "Save the answer, not the query: make a materialized view **top_spenders** with each customer's **name** and total **spent**, for customers who have spent more than ₹30,000. The starter is the query on its own.",
      starter: "SELECT c.name, sum(o.total) AS spent\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name\nHAVING sum(o.total) > 30000;",
      hint: "Put CREATE MATERIALIZED VIEW top_spenders AS in front of the query.",
      solution: "CREATE MATERIALIZED VIEW top_spenders AS\nSELECT c.name, sum(o.total) AS spent\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name\nHAVING sum(o.total) > 30000;",
      ordered: false,
      verify: rowsAndKind("top_spenders", "name, spent"),
    },
  ],
  buildsOn: ["sql-cte", "sql-normalization"],
  cheatsheet: [
    { heading: "Views", text: ["`CREATE VIEW name AS SELECT …` names a query; read it like a table.", "It stores no rows: the query runs on every read, so it's always current."] },
    { heading: "Materialized views", text: ["`CREATE MATERIALIZED VIEW name AS SELECT …` stores the answer: fast reads.", "It falls behind as data changes; `REFRESH MATERIALIZED VIEW name` makes it again."] },
    { heading: "Which one", text: ["A view to share one definition; a materialized view for a slow report read often and allowed to lag.", "REFRESH … CONCURRENTLY lets reads go on, and needs a unique index on the view."] },
  ],
};
