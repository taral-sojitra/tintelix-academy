import type { SqlTask } from "@tintelix/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkSqlTask } from "./check";
import type { Db } from "./db";
import { probeWrites } from "./tables";
import { runInRollback } from "./run";
import { openShop } from "./seed";

let db: Db;
beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

const probes = probeWrites([
  { label: "add WELCOME10 at 10%", sql: "INSERT INTO coupons (code, percent_off) VALUES ('WELCOME10', 10)" },
  { label: "add MEGA at 95%", sql: "INSERT INTO coupons (code, percent_off) VALUES ('MEGA', 95)" },
  { label: "add WELCOME10 again", sql: "INSERT INTO coupons (code, percent_off) VALUES ('WELCOME10', 20)" },
  { label: "add one with no percent", sql: "INSERT INTO coupons (code) VALUES ('ZERO')" },
  { label: "count the coupons", sql: "SELECT count(*) FROM coupons" },
]);
const RULED = "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer NOT NULL CHECK (percent_off BETWEEN 1 AND 90))";

describe("probeWrites", () => {
  it("tries each write in order and records how it came out, carrying on after a refusal", async () => {
    const { after } = await runInRollback(db, RULED, probes);
    expect(after?.ok && after.result.rows).toEqual([
      ["add WELCOME10 at 10%", "done"],
      ["add MEGA at 95%", "refused: check"],
      ["add WELCOME10 again", "refused: unique"],
      ["add one with no percent", "refused: not null"],
      ["count the coupons", "1"],
    ]);
  });

  it("says there's no table when the learner's statement didn't make it", async () => {
    const { after } = await runInRollback(db, "CREATE TABLE coupon (code text)", probes);
    expect(after?.ok && after.result.rows.map((r) => r[1])).toEqual(["no table", "no table", "no table", "no table", "no table"]);
  });

  it("names a refused link as a foreign key, and reads NULL as NULL", async () => {
    const { after } = await runInRollback(db, "CREATE TABLE reviews (id serial PRIMARY KEY, product_id integer REFERENCES products(id))", probeWrites([
      { label: "review product 999", sql: "INSERT INTO reviews (product_id) VALUES (999)" },
      { label: "review nothing", sql: "INSERT INTO reviews (product_id) VALUES (NULL)" },
      { label: "read its product", sql: "SELECT product_id FROM reviews" },
    ]));
    expect(after?.ok && after.result.rows).toEqual([["review product 999", "refused: foreign key"], ["review nothing", "done"], ["read its product", "NULL"]]);
  });

  it("reads a restrict refusal as a foreign key, too many rows plainly, and a read-only WITH as a read", async () => {
    const { after } = await runInRollback(db, "CREATE TABLE reviews (id serial PRIMARY KEY, product_id integer REFERENCES products(id) ON DELETE RESTRICT); INSERT INTO reviews (product_id) VALUES (1), (2);", probeWrites([
      { label: "delete product 1", sql: "DELETE FROM products WHERE id = 1" },
      { label: "read a product id", sql: "SELECT product_id FROM reviews WHERE product_id = (SELECT product_id FROM reviews)" },
      { label: "count them", sql: "WITH r AS (SELECT * FROM reviews) SELECT count(*) FROM r" },
    ]));
    expect(after?.ok && after.result.rows).toEqual([["delete product 1", "refused: foreign key"], ["read a product id", "error: more than one row"], ["count them", "2"]]);
  });

  it("labels test-write rows by what should and did come out", async () => {
    const task: SqlTask = { id: "p", kind: "define", prompt: "p", hint: "h", ordered: true, verify: probes, starter: "SELECT 1", solution: RULED };
    const { feedback } = await checkSqlTask(db, task, "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer NOT NULL)");
    expect(!feedback.ok && feedback.labels).toEqual(["Should come out", "Came out"]);
  });

  describe("as a task's verify", () => {
    const task: SqlTask = {
      id: "percent", kind: "define", prompt: "p", hint: "h", ordered: true, verify: probes,
      starter: "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer NOT NULL)",
      solution: RULED,
    };

    it("passes a rule written another way that does the same", async () => {
      const other = "CREATE TABLE coupons (code text PRIMARY KEY, percent_off integer NOT NULL, CONSTRAINT in_range CHECK (percent_off >= 1 AND percent_off <= 90))";
      expect((await checkSqlTask(db, task, other)).feedback).toEqual({ ok: true });
    });

    it("turns away a table that lets a bad write through, naming the test write", async () => {
      const { feedback } = await checkSqlTask(db, task, task.starter);
      expect(feedback).toMatchObject({ ok: false, kind: "rows", message: "After your statement, 2 test writes don't come out the way they should.", missing: [["add MEGA at 95%", "refused: check"], ["count the coupons", "1"]] });
    });
  });
});
