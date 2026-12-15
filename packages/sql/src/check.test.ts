import type { SqlTask } from "@tintelix/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rowsAndKind } from "./tables";
import { checkSqlTask } from "./check";
import type { Db } from "./db";
import { openShop } from "./seed";
import { describeIndexes, describeTable } from "./tables";

let db: Db;
beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

const names: SqlTask = { id: "names", prompt: "List every customer's name.", starter: "SELECT * FROM customers", hint: "h", solution: "SELECT name FROM customers", ordered: false };
const restock: SqlTask = {
  id: "restock", kind: "change", prompt: "Set the Spice Box's stock to 50.", starter: "UPDATE products SET stock = 50", hint: "h",
  solution: "UPDATE products SET stock = 50 WHERE name = 'Spice Box'", ordered: true, verify: "SELECT id, stock FROM products ORDER BY id",
};

const define: SqlTask = {
  id: "coupons", kind: "define", prompt: "p", starter: "CREATE TABLE coupons (code text, percent_off integer)", hint: "h",
  solution: "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer)", ordered: false, verify: describeTable("coupons"),
};

const indexTask: SqlTask = {
  id: "idx", kind: "define", prompt: "p", starter: "CREATE INDEX a ON orders (customer_id)", hint: "h",
  solution: "CREATE INDEX b ON orders (customer_id, ordered_at)", ordered: false, verify: describeIndexes("orders"),
};

describe("checkSqlTask", () => {
  describe("a task run with parameters", () => {
    const login: SqlTask = {
      id: "login", prompt: "p", hint: "h", ordered: false, params: [["aarav.shah@example.com"], ["x' OR '1'='1"]],
      starter: "SELECT id, name FROM customers WHERE email = 'aarav.shah@example.com';",
      solution: "SELECT id, name FROM customers WHERE email = $1;",
    };

    it("passes a query that uses $1", async () => {
      expect((await checkSqlTask(db, login, "SELECT id, name FROM customers WHERE email = $1")).feedback).toEqual({ ok: true });
    });

    it("turns away a value written into the SQL, naming the $1 it got wrong", async () => {
      const { feedback } = await checkSqlTask(db, login, login.starter);
      expect(feedback.ok).toBe(false);
      expect(!feedback.ok && feedback.message).toMatch(/^With \$1 = “x' OR '1'='1”: /);
    });

    it("says $1 inside quotes is plain text", async () => {
      const { feedback } = await checkSqlTask(db, login, "SELECT id, name FROM customers WHERE email = '$1'");
      expect(feedback).toEqual({ ok: false, kind: "kind", message: "'$1' in quotes is just the text $1. Write $1 without quotes, and the value sent fills it." });
      const joined = await checkSqlTask(db, login, "SELECT id, name FROM customers WHERE email LIKE '%$1%'");
      expect(joined.feedback).toEqual({ ok: false, kind: "kind", message: "$1 inside a longer string is just the text $1. Put it outside the quotes and join the pieces, like '%' || $1 || '%'." });
      const commented = await checkSqlTask(db, login, "-- this should use $1\nSELECT id, name FROM customers WHERE email = 'aarav.shah@example.com'");
      expect(!commented.feedback.ok && commented.feedback.message).not.toMatch(/inside|in quotes/);
    });

    it("runs a change task once per set", async () => {
      const sell: SqlTask = {
        id: "sell", kind: "change", prompt: "p", hint: "h", ordered: false, params: [["8"], ["9"]],
        starter: "UPDATE products SET stock = stock - 1 WHERE id = $1;",
        solution: "UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock > 0;",
        verify: "SELECT id, stock FROM products",
      };
      expect((await checkSqlTask(db, sell, sell.solution)).feedback).toEqual({ ok: true });
      const { feedback } = await checkSqlTask(db, sell, sell.starter);
      expect(!feedback.ok && feedback.message).toMatch(/^With \$1 = “9”: /);
    });
  });

  describe("a change task that counts the rows it changes", () => {
    const sell: SqlTask = {
      id: "sell", kind: "change", prompt: "p", hint: "h", ordered: false, params: [["8"], ["9"]], countsChanges: true,
      starter: "UPDATE products SET stock = stock - 1 WHERE id = $1;",
      solution: "UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock > 0;",
      verify: "SELECT id, stock FROM products",
    };

    it("turns away a statement that leaves the table right but reports a change where there was none", async () => {
      const { feedback } = await checkSqlTask(db, sell, "UPDATE products SET stock = GREATEST(stock - 1, 0) WHERE id = $1");
      expect(feedback).toEqual({ ok: false, kind: "rows", message: "With $1 = “9”: The table ends up right, but your statement changed 1 row where the answer changes 0. The app reads that count, so it would act as if a row changed." });
    });

    it("passes any statement that changes the same rows", async () => {
      expect((await checkSqlTask(db, sell, "UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock >= 1")).feedback).toEqual({ ok: true });
    });
  });

  describe("a define task that asks for a view", () => {
    const view: SqlTask = {
      id: "v", kind: "define", prompt: "p", hint: "h", ordered: false,
      starter: "SELECT name FROM products;",
      solution: "CREATE VIEW cheap AS SELECT name FROM products WHERE price < 1000;",
      verify: "SELECT v.name, CASE r.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' ELSE 'table' END AS relation_kind FROM cheap v, pg_class r WHERE r.relname = 'cheap'",
    };

    it("says it made a table when the rows are right but a view was asked for", async () => {
      const { feedback } = await checkSqlTask(db, view, "CREATE TABLE cheap AS SELECT name FROM products WHERE price < 1000");
      expect(feedback).toEqual({ ok: false, kind: "kind", message: "Your statement made cheap a table; the task asks for a view." });
    });
  });

  describe("a task that requires a construct", () => {
    const pune: SqlTask = {
      id: "pune", prompt: "p", hint: "h", ordered: false,
      requires: { sql: "\\bIN\\s*\\(\\s*SELECT\\b", why: "This task practises IN with a subquery: put a SELECT inside IN ( … )." },
      starter: "SELECT id FROM orders;",
      solution: "SELECT id FROM orders WHERE customer_id IN (SELECT id FROM customers WHERE city = 'Pune');",
    };

    it("turns away right rows made without it, saying why, and passes any spelling of it", async () => {
      expect((await checkSqlTask(db, pune, "SELECT o.id FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.city = 'Pune'")).feedback)
        .toEqual({ ok: false, kind: "kind", message: "The rows are right, but this task practises IN with a subquery: put a SELECT inside IN ( … )." });
      expect((await checkSqlTask(db, pune, "select id from orders where customer_id in(select id from customers where city = 'Pune')")).feedback).toEqual({ ok: true });
      expect((await checkSqlTask(db, pune, "SELECT o.id FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.city = 'Pune' AND 'IN (SELECT' <> ''")).feedback.ok).toBe(false);
    });
  });

  describe("a task whose statement must hand back rows", () => {
    const back: SqlTask = {
      id: "back", kind: "change", returns: true, prompt: "p", hint: "h", ordered: false,
      starter: "INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30);",
      solution: "INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30) RETURNING id;",
      verify: "SELECT name FROM products",
    };

    it("passes a right INSERT … RETURNING with a leftover SELECT above it", async () => {
      const { feedback } = await checkSqlTask(db, back, "SELECT id FROM products; INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30) RETURNING id");
      expect(feedback).toEqual({ ok: true });
    });

    it("turns away an INSERT followed by a separate SELECT", async () => {
      const { feedback } = await checkSqlTask(db, back, "INSERT INTO products (name, category, price, stock) VALUES ('Desk Fan', 'Home', 1899, 30); SELECT id FROM products WHERE name = 'Desk Fan'");
      expect(feedback).toEqual({ ok: false, kind: "kind", message: "The rows are right, but the task asks for one statement that changes the rows and hands them back: add RETURNING to it, rather than a separate SELECT." });
    });
  });

  describe("a verify that names its relation", () => {
    it("names the relation from relation_name, whatever the verify's text", async () => {
      const t: SqlTask = { id: "n", kind: "define", prompt: "p", hint: "h", ordered: false, starter: "SELECT 1;",
        solution: "CREATE VIEW cheap AS SELECT name FROM products WHERE price < 1000;",
        verify: rowsAndKind("cheap", ["name"]) };
      expect((await checkSqlTask(db, t, "CREATE TABLE cheap AS SELECT name FROM products WHERE price < 1000")).feedback)
        .toEqual({ ok: false, kind: "kind", message: "Your statement made cheap a table; the task asks for a view." });
    });
  });

  describe("LIMIT without ORDER BY", () => {
    const fewest: SqlTask = {
      id: "fewest", prompt: "p", hint: "h", ordered: false,
      starter: "SELECT status FROM orders GROUP BY status ORDER BY status LIMIT 1;",
      solution: "SELECT status, count(*) AS orders FROM orders GROUP BY status ORDER BY orders LIMIT 1;",
    };

    it("turns away an answer that limits without sorting, even when its rows happen to match", async () => {
      const { feedback } = await checkSqlTask(db, fewest, "SELECT status, count(*) AS orders FROM orders GROUP BY status LIMIT 1");
      expect(feedback).toEqual({ ok: false, kind: "order", message: "LIMIT without ORDER BY keeps whichever rows Postgres happens to produce first, and that can change from run to run. Add ORDER BY so LIMIT keeps the rows you mean." });
    });

    it("treats FETCH FIRST like LIMIT", async () => {
      const { feedback } = await checkSqlTask(db, fewest, "SELECT status, count(*) AS orders FROM orders GROUP BY status FETCH FIRST 1 ROW ONLY");
      expect(feedback).toMatchObject({ ok: false, kind: "order" });
    });

    it("isn't fooled by a semicolon inside a comment", async () => {
      expect((await checkSqlTask(db, fewest, "SELECT status, count(*) AS orders FROM orders GROUP BY status ORDER BY orders /* fewest; first */ LIMIT 1")).feedback).toEqual({ ok: true });
    });

    it("still passes a sorted answer, and leaves LIMIT alone where the answer doesn't sort", async () => {
      expect((await checkSqlTask(db, fewest, fewest.solution)).feedback).toEqual({ ok: true });
      const any: SqlTask = { ...fewest, solution: "SELECT count(*) AS n FROM (SELECT 1 FROM orders LIMIT 5) AS five;" };
      expect((await checkSqlTask(db, any, "SELECT count(*) AS n FROM (SELECT 1 FROM orders LIMIT 5) AS five;")).feedback).toEqual({ ok: true });
    });
  });

  describe("a change task that must run in one transaction", () => {
    const cancel: SqlTask = {
      id: "cancel", kind: "change", inTransaction: true, prompt: "p", hint: "h", ordered: false,
      starter: "BEGIN;\nUPDATE orders SET status = 'cancelled' WHERE id = 28;\nCOMMIT;",
      solution: "BEGIN;\nUPDATE orders SET status = 'cancelled' WHERE id = 28;\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);\nCOMMIT;",
      verify: "SELECT (SELECT status FROM orders WHERE id = 28) AS status, (SELECT sum(stock) FROM products) AS stock",
    };
    const opts = { savepoints: true };

    it("turns away the right changes made outside a transaction", async () => {
      const bare = "UPDATE orders SET status = 'cancelled' WHERE id = 28;\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);";
      const { feedback } = await checkSqlTask(db, cancel, bare, opts);
      expect(feedback).toMatchObject({ ok: false, kind: "kind", message: "The changes are right, but they aren't in one transaction. Put BEGIN before them and COMMIT after, so a failure halfway keeps none of them." });
    });

    it.each([
      ["an empty transaction, then the writes", "BEGIN; COMMIT;\nUPDATE orders SET status = 'cancelled' WHERE id = 28;\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);"],
      ["one write before BEGIN", "UPDATE orders SET status = 'cancelled' WHERE id = 28;\nBEGIN;\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);\nCOMMIT;"],
      ["two transactions", "BEGIN;\nUPDATE orders SET status = 'cancelled' WHERE id = 28;\nCOMMIT;\nBEGIN;\nUPDATE products SET stock = stock + 1 WHERE id IN (5, 6, 11, 15);\nCOMMIT;"],
    ])("turns away %s", async (_, answer) => {
      const { feedback } = await checkSqlTask(db, cancel, answer, opts);
      expect(feedback).toMatchObject({ ok: false, kind: "kind" });
    });

    it("passes them between BEGIN and COMMIT", async () => {
      expect((await checkSqlTask(db, cancel, cancel.solution, opts)).feedback).toEqual({ ok: true });
      expect((await checkSqlTask(db, cancel, cancel.solution.replace("BEGIN", "START TRANSACTION").replace("COMMIT", "END"), opts)).feedback).toEqual({ ok: true });
    });
  });

  describe("a change task that returns rows", () => {
    const signUp: SqlTask = {
      id: "sign-up", kind: "change", returns: true, prompt: "p", hint: "h", ordered: false,
      starter: "INSERT INTO customers (name, email, city, country, signed_up) VALUES ('Kiran Rao', 'kiran.rao@example.com', 'Pune', 'India', '2026-11-24')",
      solution: "INSERT INTO customers (name, email, city, country, signed_up) VALUES ('Kiran Rao', 'kiran.rao@example.com', 'Pune', 'India', '2026-11-24') RETURNING id",
      verify: "SELECT name, email FROM customers",
    };

    it("turns away a statement that changes the right rows but hands nothing back", async () => {
      const { feedback } = await checkSqlTask(db, signUp, signUp.starter);
      expect(feedback).toMatchObject({ ok: false, kind: "columns", message: "The rows changed the way they should, but the statement hands nothing back. Add RETURNING with the columns the task asks for." });
    });

    it("turns away the wrong returned columns", async () => {
      const { feedback } = await checkSqlTask(db, signUp, `${signUp.starter} RETURNING id, name`);
      expect(feedback).toMatchObject({ ok: false, kind: "columns", message: "Your result has 2 columns; this task wants 1." });
    });

    it("passes the solution", async () => {
      expect((await checkSqlTask(db, signUp, signUp.solution)).feedback).toEqual({ ok: true });
    });
  });

  it("talks about indexes when checking indexes", async () => {
    const { feedback } = await checkSqlTask(db, indexTask, indexTask.starter);
    expect(feedback).toMatchObject({ ok: false, message: "After your statement, 1 index doesn't look the way it should." });
  });

  it("talks about columns when checking a table definition", async () => {
    const { feedback } = await checkSqlTask(db, define, define.starter);
    expect(feedback).toMatchObject({ ok: false, kind: "rows", message: "After your statement, 1 column doesn't look the way it should." });
  });

  it("passes the solution", async () => {
    expect((await checkSqlTask(db, names, names.solution)).feedback).toEqual({ ok: true });
  });
  it("checks the last statement", async () => {
    expect((await checkSqlTask(db, names, "SELECT 1; SELECT name FROM customers")).feedback).toEqual({ ok: true });
  });
  it("explains what's wrong with the result", async () => {
    const { feedback } = await checkSqlTask(db, names, "SELECT name, city FROM customers");
    expect(feedback).toMatchObject({ ok: false, kind: "columns" });
  });
  it("turns a Postgres error into feedback", async () => {
    const { run, feedback } = await checkSqlTask(db, names, "SELECT nme FROM customers");
    expect(run.ok).toBe(false);
    expect(feedback).toMatchObject({ ok: false, kind: "error", message: "There's no column called nme. Check the spelling against the dataset card." });
  });
  it("lets Postgres point out a typo in a reading task", async () => {
    const { feedback } = await checkSqlTask(db, names, "SELEC name FROM customers");
    expect(feedback).toMatchObject({ ok: false, kind: "error" });
    if (!feedback.ok) expect(feedback.message).toMatch(/^There's a typo near SELEC/);
  });

  it("refuses a change in a reading task without running it", async () => {
    const { feedback } = await checkSqlTask(db, names, "DELETE FROM orders");
    expect(feedback).toMatchObject({ ok: false, kind: "kind" });
    if (!feedback.ok) expect(feedback.message).toContain("SELECT");
  });
  it("compares the verify query for a change task", async () => {
    expect((await checkSqlTask(db, restock, restock.solution)).feedback).toEqual({ ok: true });
    const wrong = await checkSqlTask(db, restock, restock.starter);
    expect(wrong.run.ok && wrong.run.rowCount).toBe(15);
    expect(wrong.feedback).toMatchObject({ ok: false, kind: "rows", message: "After your statement, 14 rows don't look the way they should." });
  });
});

describe("checkSqlTask with savepoints", () => {
  const task = { id: "t", prompt: "p", starter: "SELECT 1;", hint: "h", solution: "BEGIN;\nUPDATE products SET stock = 0 WHERE id = 1;\nCOMMIT;", kind: "change" as const, verify: "SELECT id, stock FROM products", ordered: false };
  it("checks an answer wrapped in BEGIN … COMMIT when the lesson allows transactions", async () => {
    const r = await checkSqlTask(db, task, "BEGIN; UPDATE products SET stock = 0 WHERE id = 1; COMMIT;", { savepoints: true });
    expect(r.feedback.ok).toBe(true);
  });
  it("refuses transaction control in a lesson that doesn't teach it", async () => {
    const r = await checkSqlTask(db, task, "BEGIN; UPDATE products SET stock = 0 WHERE id = 1; COMMIT;");
    expect(r.feedback.ok).toBe(false);
  });
});
