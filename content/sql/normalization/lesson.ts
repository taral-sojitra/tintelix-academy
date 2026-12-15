import type { SqlLesson } from "@tintelix/schema";
import { rowsAndKind } from "@tintelix/sql/tables";

/** A spreadsheet-style table: every order with its customer's name, email and city copied onto it. */
const ORDER_SHEET = `CREATE TABLE order_sheet AS
SELECT o.id AS order_id, o.ordered_at, c.name AS customer, c.email, c.city, o.total
FROM orders o JOIN customers c ON c.id = o.customer_id
ORDER BY o.id;
ALTER TABLE order_sheet ADD PRIMARY KEY (order_id);
CREATE TABLE old_sheet AS SELECT * FROM order_sheet ORDER BY order_id;
UPDATE old_sheet SET city = 'Mysuru' WHERE order_id = 54;
UPDATE old_sheet SET city = 'Vadodara' WHERE order_id = 57;`;

const KABIR = "kabir.mehta@example.com";
const KABIR_ORDERS = `SELECT o.id, c.name, c.city\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nWHERE c.id = 3\nORDER BY o.id`;

export const normalization: SqlLesson = {
  id: "sql-normalization",
  home: "sql",
  slug: "normalization",
  topic: "Normalization",
  title: "One fact, one place",
  promise: "See why a fact copied onto many rows drifts out of date, keep each fact in one place, and know when a copy is the right call.",
  minutes: 11,
  level: 2,
  setup: ORDER_SHEET,
  walk: [
    {
      id: "sheet",
      tag: "concept",
      title: "A sheet that copies the customer onto every order",
      body: "Someone exported the orders to a sheet, **order_sheet**, with the customer's name, email and city written on every order. It's easy to read: one row says everything about an order. The trouble starts when a fact about the customer changes.",
      tables: ["order_sheet"],
      callouts: [{ on: { panel: "database", table: "order_sheet", column: "city" }, text: "Each customer's city is copied onto every one of their orders." }],
      summary: "order_sheet: 60 rows, one per order, each with the customer's name, email and city.",
    },
    {
      id: "kabir",
      tag: "query",
      title: "Kabir's city is written seven times",
      body: "Kabir Mehta has 7 orders, so the sheet holds his city 7 times.",
      sql: `SELECT order_id, customer, city\nFROM order_sheet\nWHERE email = '${KABIR}'\nORDER BY order_id`,
      expect: { rows: 7, first: [2, "Kabir Mehta", "Mumbai"] },
      app: null,
      summary: "7 rows, each saying Mumbai.",
    },
    {
      id: "drift",
      tag: "watch-out",
      title: "Kabir moves, and only one row hears about it",
      body: "Kabir moves to Pune. The app that took his latest order, 51, updates that row and nothing else. Now the sheet says two different things about one person, and nothing says which is true.",
      change: "UPDATE order_sheet SET city = 'Pune' WHERE order_id = 51",
      sql: `SELECT city, count(*) AS orders\nFROM order_sheet\nWHERE email = '${KABIR}'\nGROUP BY city\nORDER BY city`,
      expect: { rows: 2, first: ["Mumbai", 6] },
      app: null,
      summary: "2 rows: Mumbai on 6 orders, Pune on 1. The sheet disagrees with itself.",
    },
    {
      id: "every-row",
      tag: "predict",
      title: "How many rows does one move change?",
      body: "To fix it, every one of Kabir's rows has to change.",
      sql: `UPDATE order_sheet\nSET city = 'Pune'\nWHERE email = '${KABIR}'`,
      expect: { rows: 7 },
      app: null,
      predict: {
        ask: "How many rows does this UPDATE change?",
        options: ["1", "7", "60"],
        answer: 1,
        of: "rows",
        why: "Every order carries its own copy of the city, so one fact about Kabir takes 7 writes. Miss one, as the app did, and the copies disagree.",
      },
      summary: "UPDATE 7: one move, seven writes.",
    },
    {
      id: "no-orders",
      tag: "query",
      title: "A customer with no orders has nowhere to go",
      body: "The sheet only has rows for orders, so a customer who hasn't ordered yet isn't on it at all: their email and city have no place to live. Delete someone's only order and their details go with it.",
      sql: "SELECT (SELECT count(*) FROM customers) AS customers,\n       (SELECT count(DISTINCT email) FROM order_sheet) AS on_the_sheet",
      expect: { rows: 1, first: [20, 15] },
      app: null,
      summary: "One row: 20 customers, but only 15 on the sheet.",
    },
    {
      id: "one-place",
      tag: "query",
      title: "One fact, one place: the city lives in customers",
      body: "The shop's own tables keep each customer once, in **customers**. An order keeps only **customer_id**, the key that points at its customer. A join brings the city to each order when it's read, so there's no copy to drift. Keeping each fact in one place like this is called **normalization**.",
      sql: KABIR_ORDERS,
      hl: [3],
      expect: { rows: 7, first: [2, "Kabir Mehta", "Mumbai"] },
      app: null,
      summary: "7 rows, Kabir's orders, each with the city from his one customers row.",
    },
    {
      id: "one-write",
      tag: "data-change",
      title: "Now a move is one write",
      body: "Kabir's move changes one row in customers. All 7 orders read Pune at once, because they all look at that one row.",
      change: "UPDATE customers SET city = 'Pune' WHERE id = 3",
      sql: KABIR_ORDERS,
      expect: { rows: 7, first: [2, "Kabir Mehta", "Pune"] },
      app: null,
      summary: "7 rows, all Pune, after changing one row.",
    },
    {
      id: "price-paid",
      tag: "query",
      title: "Not a copy: the price paid",
      body: "**order_items.unit_price** looks like a copy of products.price, but it's a fact of its own: what this order paid. When the Wireless Earbuds go up to ₹2,999, old orders must still say they cost ₹2,499. Storing it repeats no fact, so the tables are still normalized.",
      change: "UPDATE products SET price = 2999 WHERE id = 1",
      sql: "SELECT i.order_id, i.unit_price AS paid, p.price AS price_now\nFROM order_items i\nJOIN products p ON p.id = i.product_id\nWHERE i.product_id = 1\nORDER BY i.order_id",
      expect: { rows: 8, first: [3, "2499.00", "2999.00"] },
      app: null,
      summary: "8 rows: each order still paid ₹2,499; the price now is ₹2,999.",
    },
    {
      id: "orders-total",
      tag: "pattern",
      title: "A copy on purpose: orders.total",
      body: "**orders.total** is a real copy: the sum of the order's lines, stored on the order so a list of orders doesn't add up every line on every read. Copying data on purpose to make reads cheaper is **denormalizing**. It's a fair trade when reads far outnumber writes, but the copy is now yours to keep right: change a line, and the total must change with it, in the same transaction.",
      sql: "SELECT o.id, o.total, sum(i.quantity * i.unit_price) AS sum_of_lines\nFROM orders o\nJOIN order_items i ON i.order_id = o.id\nWHERE o.id = 1\nGROUP BY o.id, o.total",
      expect: { rows: 1, first: [1, "5495.00", "5495.00"] },
      app: null,
      summary: "One row: order 1's stored total, ₹5,495, matches the sum of its lines.",
    },
  ],
  syntax: {
    code: "-- One fact, one place\ncustomers (id, name, email, city)\norders    (id, customer_id → customers.id, ordered_at, total)\n\nSELECT o.id, c.city\nFROM orders o JOIN customers c ON c.id = o.customer_id;",
    notes: [
      "Keep each fact once, in the table it describes; other tables point at it by its key.",
      "A join brings the fact back when it's read, so there's no copy to go stale.",
      "The price an order paid is its own fact; a stored total is a copy (denormalized) you must keep in step.",
    ],
  },
  mistake: "Copying a customer's details onto every order. When the customer moves, every copy has to change, and the ones you miss leave the data saying two things at once. Keep the city in customers and join to it.",
  tasks: [
    {
      id: "move-on-sheet",
      kind: "change",
      prompt: "Vihaan Rao has moved to **Mysuru**. On the sheet, update every one of his rows. The starter changes only his latest order.",
      starter: "UPDATE order_sheet\nSET city = 'Mysuru'\nWHERE order_id = 54;",
      hint: "Pick his rows by email (or name), not by one order_id.",
      solution: "UPDATE order_sheet\nSET city = 'Mysuru'\nWHERE email = 'vihaan.rao@example.com';",
      ordered: false,
      verify: "SELECT order_id, city FROM order_sheet",
    },
    {
      id: "move-in-customers",
      kind: "change",
      prompt: "In the shop's own tables, Diya Patel (customer 2) has moved to **Vadodara**. Record it once so all her orders show it. The starter changes the sheet instead.",
      starter: "UPDATE order_sheet\nSET city = 'Vadodara'\nWHERE customer = 'Diya Patel';",
      hint: "The city lives in customers: change her one row there.",
      solution: "UPDATE customers\nSET city = 'Vadodara'\nWHERE id = 2;",
      ordered: false,
      verify: "SELECT id, city FROM customers",
    },
    {
      id: "find-drift",
      prompt: "**old_sheet** is a copy of the sheet that someone kept editing by hand, and it has drifted. List each **email** whose rows give more than one city, with the number of different **cities**. The starter counts the cities for every email.",
      starter: "SELECT email, count(DISTINCT city) AS cities\nFROM old_sheet\nGROUP BY email;",
      hint: "Keep only the groups whose count is more than 1: that test on a group goes in HAVING.",
      solution: "SELECT email, count(DISTINCT city) AS cities\nFROM old_sheet\nGROUP BY email\nHAVING count(DISTINCT city) > 1;",
      ordered: false,
    },
    {
      id: "pull-out-customers",
      kind: "define",
      prompt: "Pull the customers out of the sheet into their own table, **sheet_customers**, with **email**, **name** and **city**: one row per customer. The starter only reads the sheet.",
      starter: "SELECT email, customer, city\nFROM order_sheet;",
      hint: "Create sheet_customers (email text, name text, city text), then INSERT INTO it SELECT DISTINCT email, customer, city FROM order_sheet.",
      solution: "CREATE TABLE sheet_customers (email text PRIMARY KEY, name text NOT NULL, city text);\n\nINSERT INTO sheet_customers (email, name, city)\nSELECT DISTINCT email, customer, city\nFROM order_sheet;",
      ordered: false,
      verify: rowsAndKind("sheet_customers", ["email", "name", "city"]),
    },
  ],
  buildsOn: ["sql-create-table"],
  cheatsheet: [
    { heading: "The problem with copies", text: ["A fact copied onto many rows needs every copy changed; miss one and the data disagrees.", "Rows that exist only for orders leave no place for a customer with none."] },
    { heading: "One fact, one place", text: ["Keep the city in customers; orders keep customer_id.", "`JOIN customers c ON c.id = o.customer_id` brings it back when read."] },
    { heading: "Copies on purpose", text: ["order_items.unit_price is the price paid: its own fact, not a copy.", "orders.total copies the sum of the lines to make reads cheaper: that's denormalizing. Change a line, change the total."] },
  ],
};
