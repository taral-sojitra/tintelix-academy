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

  it("runs a query step and replays it, ending on the real result", async () => {
    const r = await runStep(db, walk, 1);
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

  it("leaves the shop untouched", async () => {
    await runStep(db, walk, 4);
    expect(Number((await db.query("SELECT count(*) FROM products")).rows[0]![0])).toBe(15);
  });
});
