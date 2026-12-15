import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SqlStep } from "@tintelix/schema";
import type { Db } from "./db";
import { openShop } from "./seed";
import { runStep } from "./walk";

let db: Db;
beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

const s = (over: Partial<SqlStep> & Pick<SqlStep, "id" | "tag">): SqlStep => ({ title: over.id, body: "Body.", summary: "Summary.", ...over }) as SqlStep;
const ALL = "SELECT name, category, price FROM products";
const PAGE_VIEWS = `CREATE TABLE page_views (id bigserial PRIMARY KEY, customer_id integer NOT NULL, page text NOT NULL, viewed_at timestamptz NOT NULL);
INSERT INTO page_views (customer_id, page, viewed_at) SELECT 1 + (g * 7919) % 20, 'p', timestamptz '2026-01-01' + g * interval '1 minute' FROM generate_series(1, 20000) AS g;
ANALYZE page_views;`;
const walk: SqlStep[] = [
  s({ id: "intro", tag: "concept", tables: ["products"] }),
  s({ id: "all", tag: "query", sql: ALL, expect: { rows: 15 }, scene: { kind: "requests" } }),
  s({ id: "typo", tag: "watch-out", sql: "SELECT nmae FROM customers", tables: ["customers"], expect: { error: "nmae" } }),
  s({ id: "fan", tag: "data-change", change: "INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30)", sql: ALL, expect: { rows: 16 } }),
  s({ id: "after", tag: "pattern", sql: ALL, expect: { rows: 16 } }),
];
const rows = (r: Awaited<ReturnType<typeof runStep>>) => (r.outcome?.ok ? r.outcome.result.rows.length : -1);

describe("runStep", () => {
  it("gives a concept step a snapshot of its tables, and no outcome or replay", async () => {
    const r = await runStep(db, walk, 0);
    expect(r.outcome).toBeNull();
    expect(r.replay).toBeNull();
    expect(r.snapshot).toHaveLength(1);
    expect(r.snapshot![0]).toMatchObject({ table: "products", total: 15, columns: ["id", "name", "category", "price", "stock"] });
    expect(r.snapshot![0]!.rows).toHaveLength(15);
  });

  it("doesn't replay a step whose scene fills the Database panel, since nothing would show the replay", async () => {
    const planned = await runStep(db, [s({ id: "p", tag: "query", sql: "SELECT name FROM products ORDER BY price", tables: ["products"], expect: { rows: 15 }, scene: { kind: "plan", analyze: false } })], 0);
    expect(planned.scene?.kind).toBe("plan");
    expect(planned.replay).toBeNull();
    expect(planned.snapshot).toBeUndefined();
    const failed = await runStep(db, [s({ id: "f", tag: "query", sql: "SELECT nmae FROM products", tables: ["products"], expect: { error: "nmae" }, scene: { kind: "meter" } })], 0);
    expect(failed.scene).toBeUndefined();
    expect(failed.snapshot?.[0]?.table).toBe("products");
  });

  it("runs a query step and replays it, ending on the real result", async () => {
    const r = await runStep(db, [s({ id: "q", tag: "query", sql: ALL, expect: { rows: 15 } })], 0);
    expect(rows(r)).toBe(15);
    expect(r.replay?.supported).toBe(true);
    if (r.replay?.supported) expect(r.replay.frames.at(-1)!.total).toBe(15);
  });

  it("counts the requests a requests scene sends", async () => {
    const r = await runStep(db, walk, 1);
    expect(r.scene).toMatchObject({ kind: "requests", sent: [{ sql: ALL, rows: 15 }] });
  });

  it("a failing step returns its error and a snapshot", async () => {
    const r = await runStep(db, walk, 2);
    expect(r.outcome).toMatchObject({ ok: false });
    if (r.outcome && !r.outcome.ok) expect(r.outcome.message).toContain("There's no column called nmae");
    expect(r.replay).toBeNull();
    expect(r.snapshot?.map((t) => t.table)).toEqual(["customers"]);
  });

  it("keeps a data change for its own step and every later one, but not earlier ones", async () => {
    expect(rows(await runStep(db, walk, 3))).toBe(16);
    expect(rows(await runStep(db, walk, 4))).toBe(16);
    expect(rows(await runStep(db, walk, 1))).toBe(15);
  });

  it("gives a row inserted by a data change the same id every time the step is shown", async () => {
    const ids = [
      s({ id: "intro", tag: "concept", tables: ["products"] }),
      s({ id: "fan", tag: "data-change", change: "INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30)", sql: "SELECT id FROM products WHERE name = 'Desk Fan'", expect: { rows: 1 } }),
    ];
    for (let n = 0; n < 3; n++) {
      const r = await runStep(db, ids, 1);
      expect(r.outcome?.ok && r.outcome.result.rows).toEqual([[16]]);
      expect(r.replay?.supported && r.replay.frames.at(-1)!.rows).toEqual([[16]]);
    }
  });

  it("meters the rows a query reads: a deep OFFSET reads every row it skips, keyset paging reads one page", async () => {
    const big = await openShop();
    await big.exec(PAGE_VIEWS);
    const meter = (sql: string) => runStep(big, [s({ id: "m", tag: "query", sql, expect: { rows: 10, read: 0 }, scene: { kind: "meter" } })], 0);
    const offset = await meter("SELECT id, page FROM page_views ORDER BY id LIMIT 10 OFFSET 10000");
    expect(offset.scene).toMatchObject({ kind: "meter", rowsRead: 10010, returned: 10 });
    const keyset = await meter("SELECT id, page FROM page_views WHERE id > 10000 ORDER BY id LIMIT 10");
    expect(keyset.scene).toMatchObject({ kind: "meter", rowsRead: 10, returned: 10 });
    if (offset.scene?.kind === "meter" && keyset.scene?.kind === "meter") expect(offset.scene.pages).toBeGreaterThan(keyset.scene.pages * 5);
    await big.close?.();
  }, 30000);

  it("counts each row once: a bitmap scan's index half and a CTE read add nothing to rows read", async () => {
    const big = await openShop();
    await big.exec(PAGE_VIEWS);
    await big.exec("CREATE INDEX ON page_views (customer_id)");
    const meter = (sql: string) => runStep(big, [s({ id: "m", tag: "query", sql, expect: { rows: 1, read: 0 }, scene: { kind: "meter" } })], 0);
    expect((await meter("SELECT count(*) FROM page_views WHERE customer_id = 7")).scene).toMatchObject({ kind: "meter", rowsRead: 1000 });
    expect((await meter("WITH v AS MATERIALIZED (SELECT * FROM page_views WHERE customer_id = 7) SELECT count(*) FROM v")).scene).toMatchObject({ kind: "meter", rowsRead: 1000 });
  });

  it("meters the last statement of a step with two, after running the first", async () => {
    const big = await openShop();
    await big.exec(PAGE_VIEWS);
    const r = await runStep(big, [s({ id: "m", tag: "query", sql: "CREATE INDEX ON page_views (viewed_at);\nSELECT id FROM page_views WHERE viewed_at = '2026-01-01 00:01:00+00'", expect: { rows: 1, read: 0 }, scene: { kind: "meter" } })], 0);
    expect(r.scene).toMatchObject({ kind: "meter", rowsRead: 1, returned: 1 });
  });

  it("draws a plan scene: EXPLAIN's tree, with actual rows only when it was analyzed", async () => {
    const plan = (analyze: boolean, sql = "SELECT * FROM products WHERE price > 1000") => runStep(db, [s({ id: "p", tag: "query", sql, expect: { rows: 8 }, scene: { kind: "plan", analyze } })], 0);
    const quick = await plan(false);
    expect(quick.scene).toMatchObject({ kind: "plan", analyze: false, root: { type: "Seq Scan", label: "Seq Scan on products", detail: "Filter: (price > '1000'::numeric)" } });
    expect(quick.scene?.kind === "plan" && quick.scene.root.actual).toBeUndefined();
    expect((await plan(true)).scene).toMatchObject({ kind: "plan", analyze: true, root: { actual: 8, loops: 1, removed: 7 } });
  });

  it("plans the last statement of a step with two, after running the first", async () => {
    const big = await openShop();
    await big.exec(PAGE_VIEWS);
    const r = await runStep(big, [s({ id: "p", tag: "query", sql: "CREATE INDEX pv_at ON page_views (viewed_at);\nSELECT id FROM page_views WHERE viewed_at = '2026-01-01 00:01:00+00'", expect: { rows: 1 }, scene: { kind: "plan", analyze: false } })], 0);
    expect(r.scene).toMatchObject({ kind: "plan", root: { type: "Index Scan", label: "Index Scan using pv_at on page_views" } });
  });

  it("tells a meter what kind of statement it measured, so a write isn't worded as a read", async () => {
    const r = await runStep(db, [s({ id: "m", tag: "query", sql: "CREATE TABLE events (id serial PRIMARY KEY, n integer);\nINSERT INTO events (n) SELECT g FROM generate_series(1, 100) AS g", expect: { rows: 100, read: 0 }, scene: { kind: "meter" } })], 0);
    expect(r.scene).toMatchObject({ kind: "meter", command: "INSERT", rowsRead: 0, returned: 100 });
  });

  describe("a requests scene with each", () => {
    const each = { sql: "SELECT name FROM customers WHERE id = $1", param: "customer_id" };

    it("sends the follow-up once per row with that row's value as $1, and stops at 50 sends", async () => {
      const r = await runStep(db, [s({ id: "n1", tag: "query", sql: "SELECT id, customer_id FROM orders ORDER BY id", expect: { rows: 60, requests: 50 }, scene: { kind: "requests", each } })], 0);
      if (r.scene?.kind !== "requests") throw new Error("no requests");
      expect(r.scene.sent).toHaveLength(50);
      expect(r.scene).toMatchObject({ capped: true, wanted: 61 });
      expect(r.scene.sent[0]).toMatchObject({ sql: "SELECT id, customer_id FROM orders ORDER BY id", rows: 60 });
      expect(r.scene.sent[1]).toMatchObject({ sql: each.sql, param: "6", rows: 1 });
    });

    it("sends all of a short loop", async () => {
      const r = await runStep(db, [s({ id: "n1", tag: "query", sql: "SELECT id, customer_id FROM orders WHERE id <= 3 ORDER BY id", expect: { rows: 3, requests: 4 }, scene: { kind: "requests", each } })], 0);
      expect(r.scene).toMatchObject({ kind: "requests", wanted: 4 });
      expect(r.scene?.kind === "requests" && [r.scene.sent.length, r.scene.capped]).toEqual([4, undefined]);
    });
  });

  it("meters only a query that runs", async () => {
    const r = await runStep(db, [s({ id: "m", tag: "watch-out", sql: "SELECT nope FROM products", expect: { error: "nope" }, scene: { kind: "meter" } })], 0);
    expect(r.outcome?.ok).toBe(false);
    expect(r.scene).toBeUndefined();
  });

  it("shows a step's tables beside a replay that can't follow its query", async () => {
    const union = "SELECT name FROM products WHERE price > 5000 UNION SELECT name FROM customers WHERE id = 1";
    const listed = await runStep(db, [s({ id: "u", tag: "query", sql: union, tables: ["products", "customers"], expect: { rows: 2 } })], 0);
    expect(listed.replay?.supported).toBe(false);
    expect(listed.snapshot?.map((t) => t.table)).toEqual(["products", "customers"]);
    const unlisted = await runStep(db, [s({ id: "u", tag: "query", sql: union, expect: { rows: 2 } })], 0);
    expect(unlisted.snapshot).toBeUndefined();
  });

  it("runs a step's BEGIN … COMMIT on a savepoint, and the shop stays untouched", async () => {
    const r = await runStep(db, [s({ id: "t", tag: "query", sql: "BEGIN;\nUPDATE products SET stock = 0 WHERE id = 1;\nCOMMIT;\nSELECT stock FROM products WHERE id = 1", expect: { rows: 1 } })], 0);
    expect(r.outcome?.ok && r.outcome.result.rows).toEqual([[0]]);
    expect((await db.query("SELECT stock FROM products WHERE id = 1")).rows[0]![0]).not.toBe(0);
  });

  it("plays a lanes scene before the step's query, rolling back a lane's transaction when it fails", async () => {
    const order = "INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (1, '2026-11-01', 'placed', 100)";
    const item = "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (currval('orders_id_seq'), 1, 0, 100)";
    const step = s({
      id: "lanes", tag: "watch-out", sql: "SELECT count(*) FROM orders", expect: { rows: 1 },
      scene: { kind: "lanes", names: ["No transaction", "In a transaction"], statements: [
        { lane: 0, sql: order, note: "The order is saved." },
        { lane: 0, sql: item, note: "The item fails." },
        { lane: 1, sql: "BEGIN", note: "Start." },
        { lane: 1, sql: order, note: "The order, for now." },
        { lane: 1, sql: item, note: "The item fails, and the order goes with it." },
      ] },
    });
    const r = await runStep(db, [step], 0);
    expect(r.outcome?.ok && r.outcome.result.rows).toEqual([[61]]);
    if (r.scene?.kind !== "lanes") throw new Error("no lanes");
    expect(r.scene.names).toEqual(["No transaction", "In a transaction"]);
    expect(r.scene.played.map((p) => p.outcome.ok)).toEqual([true, false, true, true, false]);
    const last = r.scene.played[4]!.outcome;
    if (!last.ok) expect(last.message).toMatch(/The transaction was rolled back, so none of its changes were kept\.$/);
    expect((await db.query("SELECT count(*) FROM orders")).rows[0]![0]).toBe(60);
  });

  it("ignores a lane's statements after its transaction failed, until COMMIT or ROLLBACK, as Postgres does", async () => {
    const item = "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 2, 0, 100)";
    const step = s({
      id: "lanes", tag: "watch-out", sql: "SELECT stock FROM products WHERE id = 8", expect: { rows: 1 },
      scene: { kind: "lanes", names: ["A", "B"], statements: [
        { lane: 0, sql: "SELECT 1", note: "Nothing." },
        { lane: 1, sql: "BEGIN", note: "Start." },
        { lane: 1, sql: item, note: "Fails." },
        { lane: 1, sql: "UPDATE products SET stock = stock - 1 WHERE id = 8", note: "Ignored." },
        { lane: 1, sql: "COMMIT", note: "Too late." },
      ] },
    });
    const r = await runStep(db, [step], 0);
    if (r.scene?.kind !== "lanes") throw new Error("no lanes");
    expect(r.scene.played[3]!.outcome).toEqual({ ok: false, message: "Ignored: this transaction already failed, so Postgres runs nothing more in it until COMMIT or ROLLBACK." });
    expect(r.outcome?.ok && r.outcome.result.rows).toEqual([[40]]);
  });

  it("answers a COMMIT after a lane's transaction failed with ROLLBACK, as Postgres does", async () => {
    const item = "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 2, 0, 100)";
    const step = s({
      id: "lanes", tag: "watch-out", sql: "SELECT count(*) FROM order_items", expect: { rows: 1 },
      scene: { kind: "lanes", names: ["A", "B"], statements: [
        { lane: 0, sql: "SELECT 1", note: "Nothing." },
        { lane: 1, sql: "BEGIN", note: "Start." },
        { lane: 1, sql: item, note: "Fails." },
        { lane: 1, sql: "COMMIT", note: "Too late." },
      ] },
    });
    const r = await runStep(db, [step], 0);
    if (r.scene?.kind !== "lanes") throw new Error("no lanes");
    expect(r.scene.played[3]!.outcome).toMatchObject({ ok: true, command: "ROLLBACK" });
  });

  describe("rewind", () => {
    const pricey = s({ id: "pricey", tag: "query", sql: "SELECT name FROM products WHERE price > 3000 ORDER BY name", expect: { rows: 2 } });
    const rewind = (sql: string, of = "pricey") => [pricey, s({ id: "fix", tag: "pattern", sql, expect: { rows: 1 }, scene: { kind: "rewind", of } })];

    it("runs the earlier step's query again and marks the rows that went and came back", async () => {
      const r = await runStep(db, rewind("SELECT name FROM products WHERE price > 2200 ORDER BY name"), 1);
      expect(r.scene?.kind).toBe("rewind");
      if (r.scene?.kind !== "rewind") return;
      expect(r.scene.of).toBe("pricey");
      expect(r.scene.title).toBe("pricey");
      expect(r.scene.before.ok && r.scene.before.result.rows).toEqual([["Bluetooth Speaker"], ["Smart Watch"]]);
      expect(r.scene.beforeMarks).toEqual(["plain", "plain"]);
      expect(rows(r)).toBe(4);
      expect(r.outcome?.ok && r.outcome.result.rows.map((x) => x[0])).toEqual(["Bluetooth Speaker", "Dumbbell Pair", "Smart Watch", "Wireless Earbuds"]);
      expect(r.scene.afterMarks).toEqual(["plain", "new", "plain", "new"]);
    });

    it("marks rows the fix dropped as gone", async () => {
      const r = await runStep(db, rewind("SELECT name FROM products WHERE price > 5000 ORDER BY name"), 1);
      if (r.scene?.kind !== "rewind") throw new Error("no rewind");
      expect(r.scene.beforeMarks).toEqual(["gone", "plain"]);
      expect(r.scene.afterMarks).toEqual(["plain"]);
    });

    it("marks one of two repeated rows", async () => {
      const walk2 = [
        s({ id: "pricey", tag: "query", sql: "SELECT category FROM products WHERE price > 3000", expect: { rows: 2 } }),
        s({ id: "fix", tag: "pattern", sql: "SELECT category FROM products WHERE price > 2400", expect: { rows: 3 }, scene: { kind: "rewind", of: "pricey" } }),
      ];
      const r = await runStep(db, walk2, 1);
      if (r.scene?.kind !== "rewind") throw new Error("no rewind");
      expect(r.scene.afterMarks.filter((m) => m === "new")).toHaveLength(1);
    });

    it("rewinds a query that failed, and marks nothing", async () => {
      const walk2 = [s({ id: "typo", tag: "watch-out", sql: "SELECT nmae FROM products", expect: { error: "nmae" } }), s({ id: "fix", tag: "pattern", sql: "SELECT name FROM products", expect: { rows: 15 }, scene: { kind: "rewind", of: "typo" } })];
      const r = await runStep(db, walk2, 1);
      if (r.scene?.kind !== "rewind") throw new Error("no rewind");
      expect(r.scene.before.ok).toBe(false);
      expect(r.scene.beforeMarks).toEqual([]);
      expect(r.scene.afterMarks).toEqual([]);
    });

    it("marks nothing when the columns differ", async () => {
      const r = await runStep(db, rewind("SELECT name, price FROM products WHERE price > 3000 ORDER BY name"), 1);
      if (r.scene?.kind !== "rewind") throw new Error("no rewind");
      expect(r.scene.beforeMarks).toEqual([]);
      expect(r.scene.afterMarks).toEqual([]);
    });
  });

  it("leaves the shop untouched", async () => {
    await runStep(db, walk, 4);
    expect(Number((await db.query("SELECT count(*) FROM products")).rows[0]![0])).toBe(15);
  });
});
