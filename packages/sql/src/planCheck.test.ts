import type { SqlTask } from "@tintelix/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkSqlTask } from "./check";
import type { Db } from "./db";
import { openShop } from "./seed";
import { planShape } from "./tables";

let db: Db;
beforeAll(async () => {
  db = await openShop();
  await db.exec(`CREATE TABLE page_views (id bigserial PRIMARY KEY, customer_id integer NOT NULL, page text NOT NULL, viewed_at timestamptz NOT NULL);
INSERT INTO page_views (customer_id, page, viewed_at) SELECT 1 + (g * 7919) % 20, 'p', timestamptz '2026-01-01' + g * interval '20 minutes' FROM generate_series(1, 20000) AS g;
ANALYZE page_views;`);
}, 30000);
afterAll(async () => { await db.close?.(); });

describe("planShape", () => {
  const task: SqlTask = {
    id: "index-it", kind: "define", prompt: "p", hint: "h", ordered: false,
    starter: "SELECT count(*) FROM page_views WHERE customer_id = 7;",
    solution: "CREATE INDEX ON page_views (customer_id);",
    verify: planShape("SELECT * FROM page_views WHERE customer_id = 7"),
  };

  it("passes an index that serves the query however it's named or what follows its first column", async () => {
    expect((await checkSqlTask(db, task, "CREATE INDEX by_customer ON page_views (customer_id, viewed_at DESC);")).feedback).toEqual({ ok: true });
  });

  it("says what the plan still does when the index doesn't serve the query", async () => {
    expect((await checkSqlTask(db, task, "CREATE INDEX ON page_views (viewed_at);")).feedback).toEqual({
      ok: false, kind: "plan", message: "After your statement, the query's plan still reads a whole table and doesn't use an index.",
    });
  });
});

describe("planShape and column order", () => {
  const task: SqlTask = {
    id: "recent", kind: "define", prompt: "p", hint: "h", ordered: false,
    starter: "SELECT 1;",
    solution: "CREATE INDEX ON page_views (customer_id, viewed_at);",
    verify: planShape("SELECT id, viewed_at FROM page_views WHERE customer_id = 3 ORDER BY viewed_at DESC LIMIT 5"),
  };

  it("turns away an index that skips the scan and the sort but starts with the wrong column", async () => {
    expect((await checkSqlTask(db, task, "CREATE INDEX ON page_views (viewed_at, customer_id);")).feedback).toEqual({
      ok: false, kind: "plan", message: "After your statement, the query's plan uses an index that starts with viewed_at instead of customer_id.",
    });
  });

  it("passes the right first column, however the rest is written", async () => {
    expect((await checkSqlTask(db, task, "CREATE INDEX recent ON page_views (customer_id, viewed_at DESC);")).feedback).toEqual({ ok: true });
  });
});

describe("usesIndex", () => {
  const task: SqlTask = {
    id: "one-day", prompt: "p", hint: "h", ordered: false, usesIndex: true,
    starter: "SELECT count(*) FROM page_views;",
    solution: "SELECT count(*) FROM page_views WHERE viewed_at >= '2026-03-01' AND viewed_at < '2026-03-02';",
  };

  it("turns away the right rows read with a whole-table scan, naming the table", async () => {
    await db.exec("CREATE INDEX IF NOT EXISTS pv_at ON page_views (viewed_at)");
    expect((await checkSqlTask(db, task, "SELECT count(*) FROM page_views WHERE viewed_at::date = '2026-03-01';")).feedback).toEqual({
      ok: false, kind: "plan", message: "The rows are right, but Postgres still reads every row of page_views (a Seq Scan), so no index is used. Run EXPLAIN on your query to see the plan.",
    });
    expect((await checkSqlTask(db, task, task.solution)).feedback).toEqual({ ok: true });
  });
});

describe("usesIndex and planner settings", () => {
  it("turns away a query that switches planner settings to get an index", async () => {
    const task: SqlTask = { id: "one-day", prompt: "p", hint: "h", ordered: false, usesIndex: true, starter: "SELECT 1;", solution: "SELECT count(*) FROM page_views WHERE viewed_at >= '2026-03-01' AND viewed_at < '2026-03-02';" };
    await db.exec("CREATE INDEX IF NOT EXISTS pv_at ON page_views (viewed_at)");
    expect((await checkSqlTask(db, task, "SET enable_seqscan = off; SELECT count(*) FROM page_views WHERE viewed_at >= '2026-03-01' AND viewed_at < '2026-03-02'")).feedback).toEqual({
      ok: false, kind: "kind", message: "Planner settings like enable_seqscan only hide the problem. Leave them alone and give Postgres an index it chooses to use.",
    });
  });
});

describe("plan checks on a task sent with parameters", () => {
  it("plans the query with the values sent, rather than failing on $1", async () => {
    const lock: SqlTask = { id: "lock", prompt: "p", hint: "h", ordered: false, planHas: "LockRows", params: [["8"], ["9"]],
      starter: "SELECT stock FROM products WHERE id = $1;", solution: "SELECT stock FROM products WHERE id = $1 FOR UPDATE;" };
    expect((await checkSqlTask(db, lock, lock.solution)).feedback).toEqual({ ok: true });
    expect((await checkSqlTask(db, lock, lock.starter)).feedback).toMatchObject({ ok: false, kind: "plan" });
  });

  it("gives feedback, not a crash, when the value is written in instead of sent", async () => {
    const lock: SqlTask = { id: "lock", prompt: "p", hint: "h", ordered: false, planHas: "LockRows", params: [["8"], ["9"]],
      starter: "SELECT stock FROM products WHERE id = $1;", solution: "SELECT stock FROM products WHERE id = $1 FOR UPDATE;" };
    const { feedback } = await checkSqlTask(db, lock, "SELECT stock FROM products WHERE id = 8 FOR UPDATE");
    expect(feedback).toMatchObject({ ok: false });
    expect(!feedback.ok && feedback.message).toMatch(/^With \$1 = “9”: /);
  });
});

describe("planHas", () => {
  const lock: SqlTask = {
    id: "lock", prompt: "p", hint: "h", ordered: false, planHas: "LockRows",
    starter: "SELECT id, stock FROM products WHERE id = 8;",
    solution: "SELECT id, stock FROM products WHERE id = 8 FOR UPDATE;",
  };

  it("turns away the right rows from a plan without the node, saying what that means for LockRows", async () => {
    expect((await checkSqlTask(db, lock, lock.starter)).feedback).toEqual({ ok: false, kind: "plan", message: "The rows are right, but the query's plan has no LockRows step: nothing is locked." });
    expect((await checkSqlTask(db, lock, lock.solution)).feedback).toEqual({ ok: true });
  });

  it("turns away a share lock, which lets another checkout lock the same rows, and passes FOR NO KEY UPDATE", async () => {
    const message = "The rows are right and locked, but only for sharing: FOR SHARE lets another transaction lock them too, and FOR KEY SHARE doesn't even stop its UPDATE. Use FOR UPDATE to hold them until this transaction ends.";
    for (const weak of ["FOR SHARE", "FOR KEY SHARE", "for key share"]) {
      expect((await checkSqlTask(db, lock, `SELECT id, stock FROM products WHERE id = 8 ${weak}`)).feedback).toEqual({ ok: false, kind: "plan", message });
    }
    expect((await checkSqlTask(db, lock, "SELECT id, stock FROM products WHERE id = 8 FOR NO KEY UPDATE")).feedback).toEqual({ ok: true });
    expect((await checkSqlTask(db, lock, "SELECT id, stock FROM products WHERE id = 8 -- not FOR UPDATE\nFOR SHARE")).feedback).toMatchObject({ ok: false, kind: "plan" });
  });

  it("names any other node plainly", async () => {
    const sorted: SqlTask = { ...lock, planHas: "Sort", solution: "SELECT id FROM products ORDER BY price;", starter: "SELECT id FROM products;", ordered: false };
    expect((await checkSqlTask(db, sorted, "SELECT id FROM products")).feedback).toEqual({ ok: false, kind: "plan", message: "The rows are right, but the query's plan has no Sort step." });
  });
});
