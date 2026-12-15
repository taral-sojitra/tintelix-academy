import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { codeOnly, runInRollback, splitStatements, statementKinds } from "./run";
import { openShop } from "./seed";

let db: Db;
beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

describe("statementKinds", () => {
  it("finds each statement's first keyword, ignoring strings and comments", () => {
    expect(statementKinds("select 1; -- delete\n update t set a = 'x; drop'")).toEqual(["SELECT", "UPDATE"]);
    expect(statementKinds("/* hi */ WITH x AS (SELECT 1) SELECT * FROM x;")).toEqual(["WITH"]);
    expect(statementKinds("  ")).toEqual([]);
  });
});

describe("splitStatements", () => {
  it("splits on semicolons outside strings and comments, keeping each statement's text", () => {
    expect(splitStatements("CREATE VIEW v AS SELECT ';' AS x; -- a; b\nDROP VIEW v;\n")).toEqual([
      { kind: "CREATE", text: "CREATE VIEW v AS SELECT ';' AS x" },
      { kind: "DROP", text: "-- a; b\nDROP VIEW v" },
    ]);
  });
});

describe("runInRollback with parameters", () => {
  const login = "SELECT id, name FROM customers WHERE email = $1";

  it("sends $1 as plain text, so an attack in the value is only a value", async () => {
    expect((await runInRollback(db, login, undefined, { params: ["aarav.shah@example.com"] })).outcome).toMatchObject({ ok: true, rowCount: 1, result: { rows: [[1, "Aarav Shah"]] } });
    expect((await runInRollback(db, login, undefined, { params: ["' OR '1'='1"] })).outcome).toMatchObject({ ok: true, rowCount: 0 });
  });

  it("says plainly when $1 has nothing sent with it, or a parameterised query has two statements", async () => {
    expect((await runInRollback(db, login)).outcome).toEqual({ ok: false, message: "This query uses $1, but nothing is sent with it." });
    expect((await runInRollback(db, `${login}; SELECT 1`, undefined, { params: ["x"] })).outcome).toEqual({ ok: false, message: "A query sent with parameters must be a single statement." });
  });

  it("doesn't mistake a $1 inside quotes for a parameter", async () => {
    expect((await runInRollback(db, "SELECT '$1' AS price")).outcome).toMatchObject({ ok: true, result: { rows: [["$1"]] } });
  });
});

describe("runInRollback and new ids", () => {
  it("hands out the same new id on every run, since nothing a run adds is kept", async () => {
    const add = "INSERT INTO orders (customer_id, ordered_at, status, total) VALUES (12, '2026-12-01', 'placed', 1299) RETURNING id";
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const { outcome } = await runInRollback(db, add);
      ids.push(outcome.ok ? outcome.result.rows[0]?.[0] : outcome.message);
    }
    expect(ids).toEqual([61, 61, 61]);
  });
});

describe("runInRollback with savepoints", () => {
  const sp = { savepoints: true } as const;
  const stock = async () => (await db.query("SELECT stock FROM products WHERE id = 1")).rows[0]![0];

  it("runs BEGIN … COMMIT inside the outer rollback, so the shop comes back untouched", async () => {
    const before = await stock();
    const r = await runInRollback(db, "BEGIN; UPDATE products SET stock = 0 WHERE id = 1; COMMIT;", "SELECT stock FROM products WHERE id = 1", sp);
    expect(r.outcome.ok).toBe(true);
    expect(r.after?.ok && r.after.result.rows).toEqual([[0]]);
    expect(await stock()).toBe(before);
  });

  it("undoes a ROLLBACK's work, and keeps what ran before BEGIN", async () => {
    const r = await runInRollback(db, "UPDATE products SET stock = 1 WHERE id = 1; BEGIN; UPDATE products SET stock = 2 WHERE id = 1; ROLLBACK;", "SELECT stock FROM products WHERE id = 1", sp);
    expect(r.outcome.ok).toBe(true);
    expect(r.after?.ok && r.after.result.rows).toEqual([[1]]);
  });

  it("rolls the transaction back when a statement in it fails, says so, and still runs the verify query", async () => {
    const r = await runInRollback(db, "BEGIN; UPDATE products SET stock = 7 WHERE id = 1; INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 1, 0, 10); COMMIT;", "SELECT stock FROM products WHERE id = 1", sp);
    expect(r.outcome.ok).toBe(false);
    if (!r.outcome.ok) expect(r.outcome.message).toMatch(/The transaction was rolled back, so none of its changes were kept\.$/);
    expect(r.after?.ok, "the verify query ran").toBe(true);
    expect(r.after?.ok && r.after.result.rows[0]?.[0]).not.toBe(7);
  });

  it("leaves a learner's own ROLLBACK TO SAVEPOINT alone", async () => {
    const r = await runInRollback(db, "BEGIN; UPDATE products SET stock = 3 WHERE id = 1; SAVEPOINT s; UPDATE products SET stock = 4 WHERE id = 1; ROLLBACK TO SAVEPOINT s; COMMIT;", "SELECT stock FROM products WHERE id = 1", sp);
    expect(r.outcome.ok).toBe(true);
    expect(r.after?.ok && r.after.result.rows).toEqual([[3]]);
  });

  it.each([
    "ROLLBACK TRANSACTION TO SAVEPOINT s",
    "ROLLBACK WORK TO s",
    "-- undo the 4\nROLLBACK TO SAVEPOINT s",
    "/* undo */ rollback to s",
  ])("leaves %s alone too", async (back) => {
    const r = await runInRollback(db, `BEGIN; UPDATE products SET stock = 3 WHERE id = 1; SAVEPOINT s; UPDATE products SET stock = 4 WHERE id = 1; ${back}; COMMIT;`, "SELECT stock FROM products WHERE id = 1", sp);
    expect(r.outcome.ok).toBe(true);
    expect(r.after?.ok && r.after.result.rows).toEqual([[3]]);
  });

  it("reports the rows a committed or rolled-back transaction changed, not COMMIT's own 0", async () => {
    const body = "UPDATE products SET stock = 0 WHERE id IN (1, 2); UPDATE orders SET status = 'cancelled' WHERE id = 1;";
    expect((await runInRollback(db, `BEGIN; ${body} COMMIT;`, undefined, sp)).outcome).toMatchObject({ ok: true, command: "COMMIT", rowCount: 3 });
    expect((await runInRollback(db, `BEGIN; ${body} ROLLBACK;`, undefined, sp)).outcome).toMatchObject({ ok: true, command: "ROLLBACK", rowCount: 3 });
  });

  it("reports the last statement that ran when a COMMIT had no transaction to end", async () => {
    expect((await runInRollback(db, "UPDATE products SET stock = 0; COMMIT;", undefined, sp)).outcome).toMatchObject({ ok: true, command: "UPDATE", rowCount: 15 });
  });

  it("refuses a second BEGIN while a transaction is open", async () => {
    const r = await runInRollback(db, "BEGIN; BEGIN; COMMIT;", undefined, sp);
    expect(r.outcome).toEqual({ ok: false, message: "A transaction is already open. COMMIT or ROLLBACK it before you BEGIN another." });
  });

  it("skips COMMIT or ROLLBACK with no transaction open, as Postgres only warns", async () => {
    const r = await runInRollback(db, "COMMIT; SELECT 1 AS one;", undefined, sp);
    expect(r.outcome.ok && r.outcome.result.rows).toEqual([[1]]);
  });

  it("still refuses transaction control without savepoints", async () => {
    const r = await runInRollback(db, "BEGIN; SELECT 1; COMMIT;");
    expect(r.outcome.ok).toBe(false);
  });
});

describe("runInRollback", () => {
  it("returns the last statement's rows with every column", async () => {
    const r = await runInRollback(db, "SELECT 1; SELECT o.id, c.id FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = 1");
    expect(r.outcome.ok).toBe(true);
    if (r.outcome.ok) {
      expect(r.outcome.result.columns).toEqual(["id", "id"]);
      expect(r.outcome.rowCount).toBe(1);
      expect(r.outcome.command).toBe("SELECT");
    }
  });
  it("reports a syntax error in plain words", async () => {
    const r = await runInRollback(db, "SELEC name FROM customers");
    expect(r.outcome.ok).toBe(false);
    if (!r.outcome.ok) {
      expect(r.outcome.message).toMatch(/^There's a typo/);
      expect(r.outcome.code).toBe("42601");
    }
  });
  it("explains that an AS name doesn't exist yet in WHERE or HAVING", async () => {
    const r = await runInRollback(db, "SELECT customer_id, sum(total) AS spent FROM orders GROUP BY customer_id HAVING spent > 20000");
    expect(r.outcome.ok).toBe(false);
    if (!r.outcome.ok) expect(r.outcome.message).toBe("spent is a name you gave with AS, but WHERE and HAVING run before SELECT names its columns. Repeat the expression instead.");
  });
  it("sends a window named with AS to a WITH step, since repeating a window in WHERE fails too", async () => {
    const r = await runInRollback(db, "SELECT id, row_number() OVER (ORDER BY id) AS n FROM orders WHERE n = 1");
    expect(r.outcome.ok).toBe(false);
    if (!r.outcome.ok) expect(r.outcome.message).toBe("n is a name you gave with AS to a window, but WHERE and HAVING run before windows are worked out. Number the rows in a WITH step, then filter in the main query.");
  });
  it("asks for a query when the editor is empty", async () => {
    const r = await runInRollback(db, "  -- nothing\n");
    expect(r.outcome).toEqual({ ok: false, message: "Write a query first." });
  });
  it("a change never survives a run", async () => {
    const r = await runInRollback(db, "DELETE FROM order_items; DELETE FROM orders");
    expect(r.outcome.ok && r.outcome.rowCount).toBe(60);
    const after = await runInRollback(db, "SELECT count(*) FROM orders");
    expect(after.outcome.ok && after.outcome.result.rows[0]?.[0]).toBe(60);
  });
  it("refuses transaction control", async () => {
    const r = await runInRollback(db, "DELETE FROM order_items; COMMIT");
    expect(r.outcome.ok).toBe(false);
    if (!r.outcome.ok) expect(r.outcome.message).toContain("runs inside its own transaction");
  });
  it("runs a verify query after the statement, inside the same transaction", async () => {
    const r = await runInRollback(db, "UPDATE products SET stock = 0 WHERE category = 'Books'", "SELECT count(*) FROM products WHERE stock = 0");
    expect(r.outcome.ok && r.outcome.rowCount).toBe(3);
    expect(r.after?.ok && r.after.result.rows[0]?.[0]).toBe(4);
  });
  it("keeps working after an error", async () => {
    await runInRollback(db, "SELECT nope FROM customers");
    const r = await runInRollback(db, "SELECT count(*) FROM customers");
    expect(r.outcome.ok && r.outcome.result.rows[0]?.[0]).toBe(20);
  });
});

describe("splitStatements and E'' strings", () => {
  it("reads a backslash-escaped quote inside E'…' as part of the string", () => {
    expect(splitStatements("SELECT E'\\''; COMMIT;").map((p) => p.kind)).toEqual(["SELECT", "COMMIT"]);
    expect(splitStatements("SELECT e'it\\'s; fine'").map((p) => p.kind)).toEqual(["SELECT"]);
  });
});

describe("strings that hide code", () => {
  it("doesn't take a string ending in e for the start of an E'' string", () => {
    expect(codeOnly("x = '%e' AND id = $1 AND y = 'z'")).toContain("$1");
  });

  it("reads a dollar-quote tag with digits, so a COMMIT after it is seen", () => {
    expect(splitStatements("UPDATE products SET stock = 0; SELECT $a1$ ' $a1$; COMMIT; SELECT 'x'").map((p) => p.kind)).toEqual(["UPDATE", "SELECT", "COMMIT", "SELECT"]);
  });
});
