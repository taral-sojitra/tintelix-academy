import { SqlLesson } from "@tintelix/schema";
import { buildReplay, checkSqlTask, normalise, openShop, runInRollback, runStep, sortTies, type Db, type PlanTreeNode } from "@tintelix/sql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getSqlLesson, getSubject, lessonSummaries, sqlLessons } from "../index";

let db: Db;
beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

/** The HLD's SQL expansion: 51 lessons in 10 modules, in teaching order. */
const HLD_MODULES: [string, string[]][] = [
  ["Reading rows", ["app-and-database", "select", "where", "null", "order-by", "distinct", "limit-offset"]],
  ["Summarising", ["aggregates", "group-by", "having", "case-when", "dates", "query-order"]],
  ["Combining tables", ["inner-join", "left-join", "left-join-where", "other-joins", "row-explosion"]],
  ["Subqueries and sets", ["subqueries", "correlated-exists", "cte", "recursive-cte", "set-operations"]],
  ["Window functions", ["window-basics", "row-number", "rank", "running-totals", "lag-lead"]],
  ["Changing data", ["insert", "update", "delete", "upsert", "transactions"]],
  ["Defining tables", ["create-table", "constraints", "foreign-keys", "alter-table", "drop-table", "truncate"]],
  ["Indexes and performance", ["create-index", "query-plan", "composite-index", "index-cost"]],
  ["Databases in real apps", ["sql-injection", "n-plus-one", "two-users", "live-schema"]],
  ["Designing tables", ["normalization", "many-to-many", "choosing-keys", "views"]],
];

describe("the SQL subject", () => {
  it("lists 51 lessons in ten modules, in the HLD's order", () => {
    const sql = getSubject("sql")!;
    expect(sql.modules.map((m) => m.title)).toEqual(HLD_MODULES.map(([t]) => t));
    expect(lessonSummaries("sql").map((l) => l.slug)).toEqual(HLD_MODULES.flatMap(([, slugs]) => slugs));
  });

  it("gives every lesson a hook title of 40 characters or fewer", () => {
    for (const l of lessonSummaries("sql")) {
      expect(l.title?.length ?? 0, l.slug).toBeGreaterThan(0);
      expect(l.title!.length, l.slug).toBeLessThanOrEqual(40);
    }
  });

  it("opens the written lessons", () => {
    const all = lessonSummaries("sql");
    expect(all[0]).toMatchObject({ id: "sql-app-and-database", order: 1, available: true, title: "Ask, and the database answers" });
    expect(all.filter((l) => l.available).map((l) => l.id)).toEqual(sqlLessons.map((l) => l.id));
  });

  it("only builds on lessons that come earlier", () => {
    const order = lessonSummaries("sql").map((l) => l.id);
    for (const stub of getSubject("sql")!.modules.flatMap((m) => m.lessons)) {
      for (const b of stub.buildsOn) expect(order.indexOf(b), `${stub.id} builds on ${b}`).toBeLessThan(order.indexOf(stub.id));
    }
  });

  it("keeps lesson 1's claims about the shop and Postgres true", () => {
    const words = JSON.stringify(getSqlLesson("app-and-database"));
    expect(words, "order_items has no id: its key is two columns").not.toMatch(/Every table here has an `id`/);
    expect(words, "Postgres does hint at the column you meant").not.toMatch(/doesn't guess/);
  });

  it("finds a lesson by slug", () => {
    expect(getSqlLesson("select")?.id).toBe("sql-select");
    expect(getSqlLesson("nope")).toBeUndefined();
  });
});

describe("module 3's other-joins lesson", () => {
  it("builds warehouses in its own shop, and the shared shop never sees it", async () => {
    const setup = getSqlLesson("other-joins")?.setup;
    expect(setup, "other-joins has a setup").toBeDefined();
    const shop = await openShop();
    await shop.exec(setup!);
    expect((await shop.query("SELECT city FROM warehouses ORDER BY city")).rows.flat()).toEqual(["Ahmedabad", "Delhi", "Jaipur", "Mumbai"]);
    await shop.close?.();
    expect((await db.query("SELECT to_regclass('warehouses')")).rows[0]![0]).toBeNull();
  });
});

describe("module 3's row-explosion lesson", () => {
  it("true-revenue rejects the join that repeats totals, and accepts summing the orders or their lines", async () => {
    const task = getSqlLesson("row-explosion")?.tasks.find((t) => t.id === "true-revenue");
    expect(task, "row-explosion has a true-revenue task").toBeDefined();
    const ok = async (sql: string) => (await checkSqlTask(db, task!, sql)).feedback.ok;
    expect(await ok("SELECT sum(o.total) FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.status = 'delivered'")).toBe(false);
    expect(await ok("SELECT sum(total) FROM orders WHERE status = 'delivered'")).toBe(true);
    expect(await ok("SELECT sum(i.quantity * i.unit_price) FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.status = 'delivered'")).toBe(true);
  });
});

describe("module 3's checkers", () => {
  const task = (slug: string, id: string) => getSqlLesson(slug)!.tasks.find((t) => t.id === id)!;
  const ok = async (slug: string, id: string, sql: string) => (await checkSqlTask(db, task(slug, id), sql)).feedback.ok;

  it("lesson 16's tasks reject the WHERE that lets NULL rows through, the workaround the lesson corrects", async () => {
    expect(await ok("left-join-where", "on-not-where", "SELECT c.name, o.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'shipped' OR o.id IS NULL")).toBe(false);
    expect(await ok("left-join-where", "shipped-count", "SELECT c.name, count(o.id) AS shipped FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'shipped' OR o.id IS NULL GROUP BY c.id, c.name")).toBe(false);
  });

  it("big-baskets rejects an exact count where the task asks for at least", async () => {
    for (const n of [3, 4]) expect(await ok("row-explosion", "big-baskets", `SELECT o.id, o.total FROM orders o JOIN order_items i ON i.order_id = o.id GROUP BY o.id, o.total HAVING count(*) = ${n}`), `= ${n}`).toBe(false);
  });
});

describe("module 3's text", () => {
  const text = (slug: string) => JSON.stringify(getSqlLesson(slug));
  it("makes no claim the shop contradicts", () => {
    expect(text("inner-join")).not.toContain("20 rows, all wrong");
    expect(text("row-explosion")).not.toContain("the real revenue");
    expect(text("row-explosion")).not.toContain("the real ₹3,11,297");
    expect(text("other-joins")).not.toContain("14 don't");
    expect(text("left-join")).not.toContain("because their o.status is NULL");
  });

  it("asks orders-and-lines for the customers who ordered, the rows its answer has", () => {
    expect(getSqlLesson("row-explosion")!.tasks.find((t) => t.id === "orders-and-lines")!.prompt).toContain("who has ordered");
  });
});

describe("module 4's checkers", () => {
  const task = (slug: string, id: string) => getSqlLesson(slug)!.tasks.find((t) => t.id === id);
  const ok = async (slug: string, id: string, sql: string) => {
    const t = task(slug, id);
    expect(t, `${slug} has a ${id} task`).toBeDefined();
    return (await checkSqlTask(db, t!, sql)).feedback.ok;
  };

  it("accept the forms the lessons teach side by side", async () => {
    expect(await ok("subqueries", "pune-by-in", "SELECT o.id, o.total FROM orders o WHERE EXISTS (SELECT 1 FROM customers c WHERE c.id = o.customer_id AND c.city = 'Pune')")).toBe(true);
    expect(await ok("subqueries", "pune-by-in", "SELECT o.id, o.total FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.city = 'Pune'")).toBe(true);
    expect(await ok("subqueries", "biggest-order", "SELECT id, total FROM orders ORDER BY total DESC LIMIT 1")).toBe(true);
    expect(await ok("correlated-exists", "has-cancelled", "SELECT name FROM customers WHERE id IN (SELECT customer_id FROM orders WHERE status = 'cancelled')")).toBe(true);
    expect(await ok("correlated-exists", "has-cancelled", "SELECT DISTINCT c.name FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'cancelled'")).toBe(true);
    expect(await ok("correlated-exists", "cancelled-count", "SELECT c.name, count(o.id) AS cancelled FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'cancelled' GROUP BY c.id, c.name")).toBe(true);
    expect(await ok("set-operations", "both-halves", "SELECT customer_id FROM orders GROUP BY customer_id HAVING min(ordered_at) < '2026-06-01' AND max(ordered_at) >= '2026-06-01'")).toBe(true);
  });

  it("reject the slips the lessons warn about", async () => {
    expect(await ok("subqueries", "pune-by-in", "SELECT id, total FROM orders WHERE customer_id = (SELECT id FROM customers WHERE city = 'Pune')")).toBe(false);
    expect(await ok("correlated-exists", "cancelled-count", "SELECT c.name, count(*) AS cancelled FROM customers c JOIN orders o ON o.customer_id = c.id AND o.status = 'cancelled' GROUP BY c.id, c.name")).toBe(false);
    expect(await ok("correlated-exists", "cancelled-count", "SELECT c.name, count(*) AS cancelled FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'cancelled' GROUP BY c.id, c.name")).toBe(false);
    expect(await ok("recursive-cte", "rajs-team", "WITH RECURSIVE team AS (SELECT id, name FROM staff UNION ALL SELECT s.id, s.name FROM staff s JOIN team t ON s.manager_id = t.id) SELECT name FROM team")).toBe(false);
    expect(await ok("recursive-cte", "rajs-team", "WITH RECURSIVE team AS (SELECT id, name, manager_id FROM staff WHERE name = 'Raj Iyer' UNION ALL SELECT s.id, s.name, s.manager_id FROM staff s JOIN team t ON s.id = t.manager_id) SELECT name FROM team")).toBe(false);
    expect(await ok("set-operations", "q2-not-q3", "SELECT customer_id FROM orders WHERE ordered_at >= '2026-07-01' AND ordered_at < '2026-10-01' EXCEPT SELECT customer_id FROM orders WHERE ordered_at >= '2026-04-01' AND ordered_at < '2026-07-01'")).toBe(false);
  });
});

describe("module 4's text", () => {
  const text = (slug: string) => JSON.stringify(getSqlLesson(slug));
  it("makes no claim Postgres or the shop contradicts", () => {
    expect(text("subqueries")).not.toContain("needs a name");
    expect(text("recursive-cte")).not.toContain("reads the rows found so far");
    expect(text("recursive-cte")).not.toContain("from the founder it finds no one");
    expect(text("correlated-exists")).not.toContain("so one order per customer survives");
    expect(text("set-operations")).not.toContain("which the labels rule out anyway");
  });

  it("pins the months step's first row with ORDER BY, and lists everyone with UNION ALL as the lesson advises", () => {
    expect(getSqlLesson("recursive-cte")!.walk.find((st) => st.id === "months")!.sql).toMatch(/ORDER BY month/);
    expect(getSqlLesson("set-operations")!.tasks.find((t) => t.id === "everyone-named")!.solution).toMatch(/UNION ALL/);
  });
});

describe("module 5's checkers", () => {
  const ok = async (slug: string, id: string, sql: string) => {
    const t = getSqlLesson(slug)!.tasks.find((x) => x.id === id);
    expect(t, `${slug} has a ${id} task`).toBeDefined();
    return (await checkSqlTask(db, t!, sql)).feedback.ok;
  };

  it("accept a group total by join, and a gap by correlated subquery", async () => {
    expect(await ok("window-basics", "category-stock", "SELECT p.name, p.category, s.category_stock FROM products p JOIN (SELECT category, sum(stock) AS category_stock FROM products GROUP BY category) s ON s.category = p.category")).toBe(true);
    expect(await ok("lag-lead", "days-since-last", "SELECT o.id, o.ordered_at, o.ordered_at - (SELECT max(o2.ordered_at) FROM orders o2 WHERE o2.customer_id = o.customer_id AND o2.ordered_at < o.ordered_at) AS days FROM orders o")).toBe(true);
  });

  it("reject the slips the lessons warn about", async () => {
    expect(await ok("rank", "rank-ties", "SELECT name, price, row_number() OVER (ORDER BY price DESC) AS price_rank FROM products")).toBe(false);
    expect(await ok("rank", "top-two-counts", "WITH s AS (SELECT p.name, count(*) AS lines FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id, p.name), r AS (SELECT name, lines, rank() OVER (ORDER BY lines DESC) AS place FROM s) SELECT name, lines FROM r WHERE place <= 2")).toBe(false);
    expect(await ok("running-totals", "running-total", "SELECT customer_id, id, ordered_at, total, sum(total) OVER (ORDER BY ordered_at, id) AS running FROM orders")).toBe(false);
    expect(await ok("lag-lead", "days-since-last", "SELECT id, ordered_at, ordered_at - lag(ordered_at) OVER (ORDER BY ordered_at, id) AS days FROM orders")).toBe(false);
    expect(await ok("lag-lead", "next-order", "SELECT customer_id, id, lead(id) OVER (ORDER BY ordered_at, id) AS next_id FROM orders")).toBe(false);
    expect(await ok("rank", "category-rank", "WITH sales AS (SELECT p.name, p.category, count(*) AS lines FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id, p.name, p.category) SELECT name, category, lines, row_number() OVER (PARTITION BY category ORDER BY lines DESC) AS place FROM sales")).toBe(false);
    expect(await ok("running-totals", "avg3", "SELECT id, total, round(avg(total) OVER (ORDER BY ordered_at ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)) AS avg3 FROM orders")).toBe(false);
  });

  it("say which way ties go, so a fair answer isn't marked wrong", () => {
    expect(getSqlLesson("rank")!.tasks.find((t) => t.id === "rank-ties")!.prompt).toContain("skips");
  });
});

describe("module 5's text", () => {
  const text = (slug: string) => JSON.stringify(getSqlLesson(slug));
  it("makes no claim Postgres or the shop contradicts", () => {
    expect(text("running-totals")).not.toContain("the day's total, not the order's");
    expect(text("row-number")).not.toContain("Number, rank and total");
    expect(getSqlLesson("lag-lead")!.walk.find((st) => st.id === "no-partition")!.sql).not.toContain("ORDER BY customer_id, ordered_at, id) AS days");
  });
});

describe("walk steps and tasks", () => {
  it.each(sqlLessons.map((l) => [l.slug, l] as const))("%s highlights only lines its steps' SQL has, none of them blank", (_, lesson) => {
    const bad = lesson.walk.flatMap((st) => (st.hl ?? []).filter((n) => !(st.sql ?? "").split("\n")[n - 1]?.trim()).map((n) => `${st.id} line ${n}`));
    expect(bad).toEqual([]);
  });

  it.each(sqlLessons.map((l) => [l.slug, l] as const))("no step of %s's walk passes one of its tasks", async (_, lesson) => {
    const shop = lesson.setup ? await openShop() : db;
    if (lesson.setup) await shop.exec(lesson.setup);
    const passing: string[] = [];
    for (const step of lesson.walk) {
      if (!step.sql || step.change || step.expect?.error) continue;
      for (const task of lesson.tasks) if ((await checkSqlTask(shop, task, step.sql, { savepoints: !!lesson.transactions })).feedback.ok) passing.push(`${step.id} passes ${task.id}`);
    }
    if (lesson.setup) await shop.close?.();
    expect(passing).toEqual([]);
  }, 60000);
});

describe("module 7's lessons", () => {
  const task = (slug: string, id: string) => getSqlLesson(slug)!.tasks.find((t) => t.id === id)!;
  const ok = async (slug: string, id: string, sql: string) => (await checkSqlTask(db, task(slug, id), sql)).feedback.ok;

  it("the typed task checks types, so a key or NOT NULL on top still passes, and the syntax panel isn't its answer", async () => {
    expect(await ok("create-table", "typed", "CREATE TABLE gift_cards (code text PRIMARY KEY, balance numeric(10,2) NOT NULL, expires_on date);")).toBe(true);
    expect(await ok("create-table", "typed", "CREATE TABLE gift_cards (code text, balance float, expires_on date);")).toBe(false);
    expect(getSqlLesson("create-table")!.syntax!.code).not.toContain("gift_cards");
  });

  it.each([
    ["constraints", "percent-rule", "INSERT INTO coupons VALUES ('A', 10);"],
    ["constraints", "unique-title", "INSERT INTO coupons VALUES ('A', 'Spring sale');"],
    ["constraints", "default-active", "INSERT INTO coupons (code) VALUES ('A');"],
    ["foreign-keys", "link-reviews", "INSERT INTO reviews (product_id, stars) VALUES (1, 4);"],
    ["foreign-keys", "cascade", "INSERT INTO reviews (product_id, stars) VALUES (1, 4);"],
    ["foreign-keys", "set-null", "INSERT INTO reviews (customer_id, stars) VALUES (3, 4);"],
  ])("%s %s still passes with a sample row added after the table", async (slug, id, sample) => {
    expect(await ok(slug, id, `${task(slug, id).solution}\n${sample}`)).toBe(true);
  });

  it("probes the rules a prompt states, not only the one it teaches", async () => {
    expect(await ok("constraints", "percent-rule", "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer CHECK (percent_off BETWEEN 1 AND 90));")).toBe(false);
    expect(await ok("foreign-keys", "link-reviews", "CREATE TABLE reviews (id serial PRIMARY KEY, product_id integer REFERENCES products(id), stars integer NOT NULL);")).toBe(false);
    expect(await ok("constraints", "stock-rule", "ALTER TABLE products ADD CHECK (stock BETWEEN 0 AND 500);")).toBe(false);
  });

  it("price-rule checks what the rule refuses, so a rule that lets 0 through fails and one written another way passes", async () => {
    expect(await ok("alter-table", "price-rule", "ALTER TABLE products ADD CHECK (price > -5);")).toBe(false);
    expect(await ok("alter-table", "price-rule", "ALTER TABLE products ADD CONSTRAINT p CHECK (0 < price);")).toBe(true);
  });

  it("no walk summary, syntax note or cheatsheet line hands over the whole stock-rule answer", () => {
    const lesson = getSqlLesson("constraints")!;
    const text = [...lesson.walk.map((st) => st.summary), ...lesson.syntax!.notes, ...lesson.cheatsheet!.flatMap((c) => c.text)].join("\n");
    expect(text).not.toMatch(/stock >= 0/);
  });

  it("the orphans step doesn't say a link already in place can now be added", () => {
    const step = getSqlLesson("foreign-keys")!.walk.find((st) => st.id === "orphans")!;
    expect(step.summary).not.toMatch(/can go in|can be added/);
  });

  it("shows the float's real sum beside numeric's exact one, which rounding would hide", async () => {
    const step = getSqlLesson("create-table")!.walk.find((st) => st.id === "float-money")!;
    const { outcome } = await runInRollback(db, step.sql!);
    expect(outcome.ok && outcome.result.rows[0]!.map(String)).toEqual(["0.30000000000000004", "0.3"]);
    // The right option is the float as printed; "0.3" would only match once rounded, so pin the index too.
    expect(step.predict!.options[step.predict!.answer]).toBe(outcome.ok ? String(outcome.result.rows[0]![0]) : "");
  });
});

describe("module 8's text", () => {
  const text = (slug: string) => JSON.stringify(getSqlLesson(slug));
  const step = (slug: string, id: string) => getSqlLesson(slug)!.walk.find((s) => s.id === id)!;

  it("doesn't say a DELETE, or any UPDATE, changes every index", () => {
    expect(text("index-cost")).not.toMatch(/every DELETE|every UPDATE of its columns|an UPDATE, the ones on its columns/);
  });

  it("calls the insert meter's count page visits, made without the id sequence", () => {
    for (const id of ["one-index", "four-indexes"]) expect(step("index-cost", id).summary).toMatch(/went to a page/);
    expect(step("index-cost", "one-index").sql).not.toMatch(/serial/);
  });

  it("doesn't say the composite index is read whole for the day alone: Postgres searches each customer's stretch", () => {
    expect(text("composite-index")).not.toMatch(/whole index/);
    expect(step("composite-index", "second-alone").body).toMatch(/search/);
  });

  it("quotes no page counts in the composite steps, which change with what the page has already read", () => {
    for (const id of ["first-column", "both-columns", "one-column-only", "second-alone", "day-first"]) expect(step("composite-index", id).summary).not.toMatch(/\d+ pages/);
  });

  it("explains an actual below the estimate under a Limit", () => {
    expect(step("query-plan", "sort").body).toMatch(/Limit stopped/);
    expect(step("composite-index", "in-order").body).toMatch(/Limit stopped/);
  });

  it("asks order-matters for those two columns, and doesn't claim a B-tree's depth never grows", () => {
    expect(getSqlLesson("composite-index")!.tasks.find((t) => t.id === "order-matters")!.prompt).toMatch(/those two columns/);
    expect(text("create-index")).not.toMatch(/however many rows/);
  });
});

describe("module 6's checkers", () => {
  const ok = async (slug: string, id: string, sql: string) =>
    (await checkSqlTask(db, getSqlLesson(slug)!.tasks.find((t) => t.id === id)!, sql, { savepoints: !!getSqlLesson(slug)!.transactions })).feedback.ok;
  const wrap = (body: string) => `BEGIN;\n${body}\nCOMMIT;`;

  it("cancel-order rejects cancelling every order, the UPDATE lesson's missing WHERE", async () => {
    expect(await ok("transactions", "cancel-order", wrap("UPDATE orders SET status = 'cancelled';\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);"))).toBe(false);
  });

  it("fix-quantity rejects writes that reach past order 26's speaker line", async () => {
    const [qty, total, stock] = ["UPDATE order_items SET quantity = 2 WHERE order_id = 26 AND product_id = 4;", "UPDATE orders SET total = total + 3499 WHERE id = 26;", "UPDATE products SET stock = stock - 1 WHERE id = 4;"];
    expect(await ok("transactions", "fix-quantity", wrap([qty, total, stock].join("\n")))).toBe(true);
    expect(await ok("transactions", "fix-quantity", wrap([qty, "UPDATE orders SET total = total + 3499;", stock].join("\n")))).toBe(false);
    expect(await ok("transactions", "fix-quantity", wrap(["UPDATE order_items SET quantity = 2 WHERE product_id = 4;", total, stock].join("\n")))).toBe(false);
    expect(await ok("transactions", "fix-quantity", wrap([qty, total, "UPDATE products SET stock = stock - 1 WHERE id IN (4, 13);"].join("\n")))).toBe(false);
  });

  it("says where order 61's id comes from only as the SQL shown can give it", () => {
    const step = getSqlLesson("transactions")!.walk.find((st) => st.id === "begin-commit")!;
    if (!/RETURNING/i.test(step.sql!)) expect(step.body).not.toMatch(/got 61 back|61 came back|returned 61/i);
  });

  it("place-order rejects the order in one transaction and its line and stock in another: the half-order the lesson warns about", async () => {
    const order = "INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (17, '2026-12-05', 'placed', 1199);";
    const rest = "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (61, 13, 1, 1199);\nUPDATE products SET stock = stock - 1 WHERE id = 13;";
    expect(await ok("transactions", "place-order", `${wrap(order)}\n${wrap(rest)}`)).toBe(false);
  });
});

describe("module 2's checkers", () => {
  it("top-status rejects an answer with no ORDER BY, which LIMIT cuts in hash order", async () => {
    const task = getSqlLesson("query-order")!.tasks.find((t) => t.id === "top-status")!;
    const unsorted = await checkSqlTask(db, task, "SELECT status, count(*) AS orders FROM orders GROUP BY status LIMIT 1");
    expect(unsorted.feedback.ok).toBe(false);
  });
});

describe("module 2's text", () => {
  const text = (slug: string) => JSON.stringify(getSqlLesson(slug));
  it("makes no claim Postgres or the shop contradicts", () => {
    expect(text("case-when")).not.toContain("FILTER gives NULL when no row matches");
    expect(text("case-when")).not.toContain("and says NULL for none");
    expect(text("query-order")).not.toContain("Order 1, ₹5,495");
    expect(text("query-order")).not.toContain("Many other databases refuse");
    expect(text("having")).not.toContain("a plain row test in HAVING still works");
  });

  it("still teaches CASE in ORDER BY in the walk, which the custom-order task needs", () => {
    const bodies = getSqlLesson("case-when")!.walk.map((st) => st.body).join(" ");
    expect(bodies).toContain("ORDER BY");
  });
});

describe("module 2's query-order lesson", () => {
  it("replays its full query clause by clause, in the order Postgres runs them", async () => {
    const step = getSqlLesson("query-order")?.walk?.find((st) => st.id === "run-order");
    expect(step, "query-order has a run-order step").toBeDefined();
    const replay = await buildReplay(db, step!.sql!);
    expect(replay.supported ? replay.frames.map((f) => f.clause) : replay.reason).toEqual(["FROM", "WHERE", "GROUP BY", "HAVING", "SELECT", "ORDER BY", "LIMIT"]);
  });
});

describe("module 2's dates lesson", () => {
  it("stores the same moments, and runs on UTC, whatever time zone the session started in", async () => {
    const lesson = getSqlLesson("dates");
    expect(lesson?.setup, "dates has a setup").toBeDefined();
    const shop = await openShop();
    await shop.exec("SET TimeZone = 'Asia/Kolkata'");
    await shop.exec(lesson!.setup!);
    const placed = await shop.query("SELECT placed_at, current_setting('TimeZone') FROM orders WHERE id = 18");
    expect(placed.rows[0]!.map(normalise)).toEqual(["2026-03-31T14:54:00.000Z", "UTC"]);
    const march = await shop.query("SELECT count(*) FROM orders WHERE placed_at >= '2026-03-01' AND placed_at < '2026-04-01'");
    expect(normalise(march.rows[0]![0])).toBe("7");
    await shop.close?.();
  });
});

describe("module 2's pivot task", () => {
  it("accepts FILTER and both CASE forms, which agree on counts", async () => {
    const task = getSqlLesson("case-when")!.tasks.find((t) => t.id === "status-columns");
    expect(task, "case-when has a status-columns task").toBeDefined();
    const answers = [
      "SELECT customer_id, count(*) FILTER (WHERE status = 'delivered') AS delivered, count(*) FILTER (WHERE status = 'cancelled') AS cancelled FROM orders GROUP BY customer_id ORDER BY customer_id",
      "SELECT customer_id, sum(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered, sum(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled FROM orders GROUP BY customer_id ORDER BY customer_id",
      "SELECT customer_id, count(CASE WHEN status = 'delivered' THEN 1 END) AS delivered, count(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled FROM orders GROUP BY customer_id ORDER BY customer_id",
    ];
    for (const answer of answers) expect((await checkSqlTask(db, task!, answer)).feedback.ok, answer).toBe(true);
  });
});

describe("module 9's checkers", () => {
  const task = (slug: string, id: string) => getSqlLesson(slug)!.tasks.find((t) => t.id === id)!;

  it("two-users sell-one turns away a clamp that reports a sale of a sold-out product", async () => {
    for (const clamp of ["GREATEST(stock - 1, 0)", "CASE WHEN stock > 0 THEN stock - 1 ELSE stock END"]) {
      expect((await checkSqlTask(db, task("two-users", "sell-one"), `UPDATE products SET stock = ${clamp} WHERE id = $1`)).feedback.ok).toBe(false);
    }
  });

  it("two-users hold-the-row turns away a share lock", async () => {
    expect((await checkSqlTask(db, task("two-users", "hold-the-row"), "SELECT stock FROM products WHERE id = 8 FOR KEY SHARE")).feedback.ok).toBe(false);
  });

  it("live-schema add-empty takes any whole-number type, but not a default that fills in counts", async () => {
    const add = task("live-schema", "add-empty");
    for (const type of ["integer", "int", "bigint", "smallint"]) {
      expect((await checkSqlTask(db, add, `ALTER TABLE orders ADD COLUMN item_count ${type}`)).feedback, type).toEqual({ ok: true });
    }
    expect((await checkSqlTask(db, add, "ALTER TABLE orders ADD COLUMN item_count integer DEFAULT 0")).feedback.ok).toBe(false);
    expect((await checkSqlTask(db, add, "ALTER TABLE orders ADD COLUMN item_count text")).feedback.ok).toBe(false);
  });

  it("live-schema's require step shows the rule at work, not a replay of the system catalog", () => {
    const step = getSqlLesson("live-schema")!.walk.find((st) => st.id === "require")!;
    expect(step.sql).not.toContain("information_schema");
    expect(step.expect?.error).toBe("item_count can't be empty (NULL) in orders");
  });

  it("live-schema's refused step says why the error's DEFAULT advice doesn't fit here", () => {
    const body = getSqlLesson("live-schema")!.walk.find((st) => st.id === "required-now")!.body;
    expect(body).toContain("The error suggests a DEFAULT");
  });
});

describe("module 10's checkers and text", () => {
  const lessonDb = async (slug: string) => {
    const shop = await openShop();
    const setup = getSqlLesson(slug)!.setup;
    if (setup) await shop.exec(setup);
    return shop;
  };
  const verdict = async (slug: string, id: string, sql: string) => {
    const shop = await lessonDb(slug);
    const { feedback } = await checkSqlTask(shop, getSqlLesson(slug)!.tasks.find((t) => t.id === id)!, sql);
    await shop.close?.();
    return feedback;
  };

  it("turns away a key table whose first pair column can be empty", async () => {
    expect((await verdict("choosing-keys", "wishlist", "CREATE TABLE wishlist (id serial PRIMARY KEY, customer_id integer REFERENCES customers(id), product_id integer NOT NULL REFERENCES products(id), UNIQUE (customer_id, product_id))")).ok).toBe(false);
    expect((await verdict("many-to-many", "tags", "CREATE TABLE tags (id serial PRIMARY KEY, name text NOT NULL UNIQUE); CREATE TABLE product_tags (id serial PRIMARY KEY, product_id integer REFERENCES products(id), tag_id integer NOT NULL REFERENCES tags(id), UNIQUE (product_id, tag_id))")).ok).toBe(false);
  });

  it("turns away the wrong kind of relation where a table or materialized view is asked for", async () => {
    expect(await verdict("views", "refresh-report", "DROP MATERIALIZED VIEW category_sales; CREATE TABLE category_sales AS SELECT p.category, sum(i.quantity) AS units, sum(i.quantity * i.unit_price) AS sales FROM order_items i JOIN products p ON p.id = i.product_id GROUP BY p.category"))
      .toMatchObject({ ok: false, message: "Your statement made category_sales a table; the task asks for a materialized view." });
    expect(await verdict("normalization", "pull-out-customers", "CREATE VIEW sheet_customers AS SELECT DISTINCT email, customer AS name, city FROM order_sheet"))
      .toMatchObject({ ok: false, message: "Your statement made sheet_customers a view; the task asks for a table." });
  });

  it("doesn't name the check's own alias when a view lacks a column", async () => {
    const feedback = await verdict("views", "product-units", "CREATE VIEW product_units AS SELECT p.name, sum(i.quantity) FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.name");
    expect(feedback.ok).toBe(false);
    expect(feedback.ok ? "" : feedback.message).not.toContain("v.units");
  });

  it("calls only a real copy denormalizing: orders.total, not the price paid", () => {
    const lesson = getSqlLesson("normalization")!;
    const paid = lesson.walk.find((st) => st.id === "price-paid")!;
    expect(paid.body).not.toMatch(/denormaliz/i);
    const total = lesson.walk.find((st) => st.id === "orders-total")!;
    expect(total.body).toMatch(/denormalizing/);
    expect(JSON.stringify(lesson.cheatsheet)).not.toMatch(/unit_price[^"]*denormaliz/i);
  });

  it("counts the joins a step's title promises", () => {
    const step = getSqlLesson("many-to-many")!.walk.find((st) => st.id === "customers-to-products")!;
    expect(step.title).toMatch(/three joins/);
    expect(step.sql!.match(/\bJOIN\b/g)).toHaveLength(3);
  });

  it("doesn't let a quantity change pass as the whole story when orders.total depends on it", () => {
    const step = getSqlLesson("choosing-keys")!.walk.find((st) => st.id === "change-the-pair")!;
    expect(step.body).toContain("orders.total");
  });
});

describe("deferred items: checkers", () => {
  const task = (slug: string, id: string) => getSqlLesson(slug)!.tasks.find((t) => t.id === id)!;
  const solo = (sql: string) => sql.replace(/;\s*$/, "").replace(/\s+/g, " ").trim().toLowerCase();

  it("no hint is its task's whole solution", () => {
    const giveaways = sqlLessons.flatMap((l) => l.tasks.filter((t) => solo(t.hint) === solo(t.solution)).map((t) => `${l.slug}/${t.id}`));
    expect(giveaways).toEqual([]);
  });

  it("lag-lead long-gaps turns away >= where the prompt says more than", async () => {
    const t = task("lag-lead", "long-gaps");
    const atLeast = t.solution.replace(/days > (\d+)/, "days >= $1");
    expect(atLeast).not.toBe(t.solution);
    expect((await checkSqlTask(db, t, atLeast)).feedback.ok).toBe(false);
  });

  it("every parameter set of a read task returns rows, so each set checks something", async () => {
    const empty: string[] = [];
    for (const l of sqlLessons) for (const t of l.tasks) {
      if (!t.params || (t.kind ?? "read") !== "read") continue;
      for (const set of t.params) {
        // An attack string is meant to find nothing; the check is that ordinary values do.
        if (set.some((v) => v.includes("'"))) continue;
        const { outcome } = await runInRollback(db, t.solution, undefined, { params: set });
        if (outcome.ok && outcome.result.rows.length === 0) empty.push(`${l.slug}/${t.id} $1 = ${set[0]}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("the upsert tasks require ON CONFLICT; pune-by-in invites IN without demanding it", () => {
    expect(task("subqueries", "pune-by-in").prompt).not.toMatch(/using IN/);
    for (const id of ["update-city", "cart-add", "skip-taken"]) expect(task("upsert", id).requires?.sql, id).toMatch(/CONFLICT/);
  });
});

describe("deferred items: text", () => {
  const lesson = (slug: string) => getSqlLesson(slug)!;
  const step = (slug: string, id: string) => lesson(slug).walk.find((st) => st.id === id)!;

  it("lesson 1 counts the cards the App panel shows", () => {
    expect(step("app-and-database", "one-request").summary).not.toContain("15 product cards");
  });

  it("GROUP BY opens without a count the walk never made, and doesn't say it sorts", () => {
    expect(step("group-by", lesson("group-by").walk[0]!.id).body).not.toContain("20 customers");
    expect(JSON.stringify(lesson("group-by"))).not.toMatch(/sorts the rows into/i);
  });

  it("running totals mention ties from the start and explain sum(sum(total))", () => {
    expect(lesson("running-totals").walk[0]!.body).toMatch(/same date|tie/i);
    expect(step("running-totals", "by-day").body).toContain("sum(sum(total))");
  });

  it("the plan lesson tells EXPLAIN's ANALYZE option from the ANALYZE command", () => {
    expect(JSON.stringify(lesson("query-plan").walk)).toMatch(/ANALYZE command/);
  });

  it("the injection lesson says names can't be parameters", () => {
    expect(lesson("sql-injection").syntax.notes.join(" ")).toMatch(/column name/i);
  });

  it("the IS NULL step's filter changes who comes back", () => {
    const st = step("left-join-where", "is-null");
    expect(st.sql).toContain("'shipped'");
    expect(st.expect?.rows).toBe(10);
  });

  it("normalization has a task that hunts drift with GROUP BY … HAVING", () => {
    const t = lesson("normalization").tasks.find((x) => x.id === "find-drift");
    expect(t?.solution).toMatch(/HAVING count\(DISTINCT city\) > 1/);
  });
});

describe("deferred items: review", () => {
  it("the view's plan step explains why a LEFT JOIN shows as a Right Join", () => {
    expect(getSqlLesson("views")!.walk.find((st) => st.id === "view-plan")!.body).toMatch(/Right Join/);
  });
});

describe("module 1's keyset paging", () => {
  const lesson = getSqlLesson("limit-offset")!;
  let shop: Db;
  beforeAll(async () => {
    shop = await openShop();
    await shop.exec(lesson.setup!);
  }, 30000);
  afterAll(async () => { await shop.close?.(); });

  it("rejects the OFFSET answer to the keyset task, since page_views' ids have gaps", async () => {
    const task = lesson.tasks.find((t) => t.id === "keyset")!;
    const offset = await checkSqlTask(shop, task, "SELECT id, page FROM page_views ORDER BY id LIMIT 10 OFFSET 500");
    expect(offset.feedback.ok).toBe(false);
  });

  it("shows the same rows on the deep page and the keyset step", async () => {
    const at = (id: string) => lesson.walk.findIndex((st) => st.id === id);
    const rows = async (i: number) => {
      const r = await runStep(shop, lesson.walk, i);
      return r.outcome?.ok ? r.outcome.result.rows : [];
    };
    const deep = await rows(at("deep-page"));
    expect(deep).toHaveLength(10);
    expect(await rows(at("keyset"))).toEqual(deep);
  });
});

describe("module 1's text", () => {
  it("makes no claim the shop or Postgres contradicts", () => {
    const words = JSON.stringify(["distinct", "limit-offset", "where", "order-by"].map((slug) => getSqlLesson(slug)));
    for (const wrong of ["India 17 times, then UAE", "in the order they were stored", "the only tests that see a NULL", "The last table lamp sells", "Text sorts A to Z"]) {
      expect(words, wrong).not.toContain(wrong);
    }
    expect(JSON.stringify(getSqlLesson("limit-offset")), "keyset paging needs a unique sort key").toMatch(/unique/);
  });
});

/**
 * Lessons whose subject is a query the replay can't take apart: a subquery, EXISTS, WITH RECURSIVE, UNION, or a window
 * frame (ROWS BETWEEN, which its parser can't read); or a statement that isn't a query, like CREATE VIEW and REFRESH.
 * Their tasks show the result and the replay's reason instead, and their walk steps show the tables they list.
 */
const BEYOND_REPLAY = new Set(["subqueries", "correlated-exists", "recursive-cte", "set-operations", "running-totals", "transactions", "composite-index", "views"]);

/**
 * How long work takes in this process's CPU time, in ms. The build runs many test files at once, and the wall clock would
 * also count the wait for the others; CPU time counts only the step's own work, which is what a learner's browser, running
 * one step at a time, waits for. Each test file runs in its own process, so no other file's work is counted.
 */
async function cpuTime<T>(work: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = process.cpuUsage();
  const value = await work();
  const used = process.cpuUsage(start);
  return { value, ms: (used.user + used.system) / 1000 };
}

describe.each(sqlLessons.map((l) => [l.slug, l] as const))("SQL lesson %s", (_, lesson) => {
  /** A lesson with a setup gets its own shop, so its extra tables never reach another lesson's checks. */
  let own: Db | undefined;
  beforeAll(async () => {
    if (!lesson.setup) return;
    own = await openShop();
    await own.exec(lesson.setup);
  }, 30000);
  afterAll(async () => { await own?.close?.(); });
  const shop = () => own ?? db;

  const stub = getSubject("sql")!.modules.flatMap((m) => m.lessons).find((s) => s.id === lesson.id);

  it("matches the schema and its listing", () => {
    expect(SqlLesson.safeParse(lesson).error?.issues ?? []).toEqual([]);
    expect(stub, "listed in the SQL subject").toBeDefined();
    expect({ slug: lesson.slug, topic: lesson.topic, title: lesson.title, buildsOn: lesson.buildsOn })
      .toEqual({ slug: stub!.slug, topic: stub!.topic, title: stub!.title, buildsOn: stub!.buildsOn });
  });

  it.each(lesson.walk.map((st, i) => [st.id, i] as const))("walk step %s runs and shows what it says", async (_, i) => {
    const walk = lesson.walk;
    const step = walk[i]!;
    const { value: run, ms } = await cpuTime(() => runStep(shop(), walk, i));
    expect(ms, "runs within 500 ms of work").toBeLessThan(500);
    const out = run.outcome;
    if (!step.sql) {
      expect(out).toBeNull();
      for (const t of step.tables ?? []) expect(run.snapshot?.map((x) => x.table), `snapshot of ${t}`).toContain(t);
    } else if (step.expect?.error !== undefined) {
      expect(out?.ok, "fails on purpose").toBe(false);
      if (out && !out.ok) expect(out.message).toContain(step.expect.error);
    } else {
      expect(out?.ok ? "" : out?.message, "runs").toBe("");
      if (!out?.ok) return;
      const rows = out.result.columns.length ? out.result.rows.length : out.rowCount;
      expect(rows, "expect.rows").toBe(step.expect!.rows);
      if (step.expect?.first) expect(out.result.rows[0]?.map(normalise), "expect.first").toEqual(step.expect.first.map(normalise));
      if (step.predict?.of === "rows") expect(step.predict.options[step.predict.answer], "the right option is the row count").toBe(String(rows));
      if (step.predict?.of === "first") {
        // The learner picks from what the cell shows, so the value as printed counts as well as the rounded one.
        const first = out.result.rows[0]?.[0];
        expect([normalise(first), String(first)], "the right option is the first value").toContain(step.predict.options[step.predict.answer]);
      }
      const view = step.app === null ? null : (step.app ?? lesson.app);
      if (view) for (const f of Object.values(view.fields)) if (f) expect(out.result.columns, `app field ${f}`).toContain(f);
      if (step.scene?.kind === "meter") expect(run.scene?.kind === "meter" ? run.scene.rowsRead : -1, "expect.read: rows the query read").toBe(step.expect!.read);
      if (step.expect?.plan) {
        const nodes: string[] = [];
        const walkTree = (n: PlanTreeNode) => { nodes.push(n.type, n.label); n.children.forEach(walkTree); };
        if (run.scene?.kind === "plan") walkTree(run.scene.root);
        expect(nodes.some((x) => x === step.expect!.plan || x.startsWith(`${step.expect!.plan} `)), `expect.plan: the plan has a ${step.expect.plan} (it has ${nodes.join(" / ")})`).toBe(true);
      }
      if (step.expect?.requests !== undefined) expect(run.scene?.kind === "requests" ? run.scene.sent.length : 0, "requests sent").toBe(step.expect.requests);
      if (step.scene?.kind === "rewind") {
        const sc = run.scene?.kind === "rewind" ? run.scene : null;
        const now = run.outcome;
        const differ =
          !!sc &&
          (sc.before.ok !== !!now?.ok ||
            [...sc.beforeMarks, ...sc.afterMarks].some((m) => m !== "plain") ||
            (sc.before.ok && !!now?.ok && sc.before.result.columns.length !== now.result.columns.length));
        expect(differ, "a rewind's two runs return different results").toBe(true);
      }
    }
    for (const c of step.callouts ?? []) {
      const tables = c.on.panel === "result"
        ? out?.ok ? [{ columns: out.result.columns, rows: out.result.rows }] : []
        : run.snapshot ?? (run.replay?.supported ? [run.replay.frames.at(-1)!] : []);
      expect(tables.length, `callout "${c.text}" has a panel to sit in`).toBeGreaterThan(0);
      if (c.on.column) expect(tables.some((t) => t.columns.includes(c.on.column!)), `callout column ${c.on.column}`).toBe(true);
      if (c.on.row !== undefined) expect(tables.some((t) => t.rows.length > c.on.row!), `callout row ${c.on.row}`).toBe(true);
    }
  });

  it.each(lesson.tasks.map((t) => [t.id, t] as const))("task %s: starter runs, solution passes, answer is sound", async (_, task) => {
    const opts = { savepoints: !!lesson.transactions };
    const starter = await runInRollback(shop(), task.starter, undefined, { ...opts, params: task.params?.[0] });
    expect(starter.outcome.ok ? "" : starter.outcome.message, "the starter runs").toBe("");
    expect((await checkSqlTask(shop(), task, task.starter, opts)).feedback.ok, "the starter doesn't already pass").toBe(false);
    const solved = await checkSqlTask(shop(), task, task.solution, opts);
    expect(solved.feedback, "the solution passes its own check").toEqual({ ok: true });
    if (task.ordered && (task.kind ?? "read") === "read") {
      expect(task.answer ?? task.solution, "an ordered task's answer sorts").toMatch(/ORDER\s+BY/i);
      expect(await sortTies(shop(), task.answer ?? task.solution, task.params?.[0]), "an ordered task's answer sorts to one order only").toBe(0);
    }
    // The replay can't fill in $1, so a task sent with parameters isn't replayed.
    if (!BEYOND_REPLAY.has(lesson.slug) && !task.params) {
      const replay = await buildReplay(shop(), task.solution);
      expect(replay.supported ? "" : replay.reason, "the solution can be replayed").toBe("");
    } else if (!task.params) {
      // Beyond the replay is fine, but only for a reason the replay gives on purpose, not a fault.
      const replay = await buildReplay(shop(), task.solution);
      if (!replay.supported) {
        expect(replay.reason, "a reason the replay gives on purpose").toMatch(/^(The replay |There's no table|Every run happens)/);
        expect(replay.reason, "not a replay fault").not.toMatch(/^The replay (didn't match|couldn't follow this query)/);
      }
    }
  }, 20000);
});
