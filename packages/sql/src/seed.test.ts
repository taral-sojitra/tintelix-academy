import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { openShop } from "./seed";
import { SHOP_TABLES } from "./tables";

let db: Db;
const one = async (sql: string) => Number((await db.query(sql)).rows[0]?.[0]);

beforeAll(async () => { db = await openShop(); }, 30000);
afterAll(async () => { await db.close?.(); });

describe("the Tintelix Shop seed", () => {
  it("has the planned number of rows", async () => {
    expect(await one("SELECT count(*) FROM customers")).toBe(20);
    expect(await one("SELECT count(*) FROM products")).toBe(15);
    expect(await one("SELECT count(*) FROM orders")).toBe(60);
    const lines = await one("SELECT count(*) FROM order_items");
    expect(lines).toBeGreaterThanOrEqual(140);
    expect(lines).toBeLessThanOrEqual(160);
  });

  it("keeps every order total equal to its lines", async () => {
    expect(await one(`SELECT count(*) FROM orders o WHERE o.total <>
      (SELECT sum(quantity * unit_price) FROM order_items i WHERE i.order_id = o.id)`)).toBe(0);
  });

  it("has the gaps lessons need: customers with no orders, NULL cities, few coupons", async () => {
    expect(await one("SELECT count(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)")).toBeGreaterThanOrEqual(3);
    expect(await one("SELECT count(*) FROM customers WHERE city IS NULL")).toBeGreaterThanOrEqual(3);
    const coupons = await one("SELECT count(*) FROM orders WHERE coupon IS NOT NULL");
    expect(coupons).toBeGreaterThanOrEqual(2);
    expect(coupons).toBeLessThan(30);
    expect(await one("SELECT count(DISTINCT category) FROM products")).toBe(4);
  });

  it("is analyzed, so the planner knows each table's real row count", async () => {
    const counts = (await db.query("SELECT relname, reltuples::int FROM pg_class WHERE relname IN ('customers', 'orders', 'order_items', 'products') ORDER BY relname")).rows;
    expect(counts).toEqual([["customers", 20], ["order_items", 150], ["orders", 60], ["products", 15]]);
  });

  it("is the same every time", async () => {
    const again = await openShop();
    const a = await db.query("SELECT * FROM orders ORDER BY id");
    const b = await again.query("SELECT * FROM orders ORDER BY id");
    expect(b.rows).toEqual(a.rows);
    await again.close?.();
  }, 30000);

  it("has a staff table: 8 people, one founder, chains up to 4 deep", async () => {
    expect(await one("SELECT count(*) FROM staff")).toBe(8);
    expect(await one("SELECT count(*) FROM staff WHERE manager_id IS NULL")).toBe(1);
    expect(await one(`WITH RECURSIVE chain(id, depth) AS (
        SELECT id, 1 FROM staff WHERE manager_id IS NULL
        UNION ALL SELECT s.id, c.depth + 1 FROM staff s JOIN chain c ON s.manager_id = c.id)
      SELECT max(depth) FROM chain`)).toBe(4);
  });

  it("keeps the four shop tables' rows exactly as they were, so no existing task changes its answer", async () => {
    const hash = async (table: string, key: string) => String((await db.query(`SELECT md5(string_agg(t::text, '|' ORDER BY ${key})) FROM ${table} t`)).rows[0]![0]);
    expect(await hash("customers", "t.id")).toBe("6c8cabd6e42ad44b2bf51ac4738bd264");
    expect(await hash("products", "t.id")).toBe("d0ca2c520ef591a6bb9d61e22986aab1");
    expect(await hash("orders", "t.id")).toBe("63bd7f76c4d992e491c4169ec647e409");
    expect(await hash("order_items", "t.order_id, t.product_id")).toBe("35e4f5c0d25af6498eb511bfcd0a0343");
  });

  it("describes the same columns the database has", async () => {
    const { rows } = await db.query(`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`);
    const actual = rows.map((r) => `${r[0]}.${r[1]}`);
    const described = [...SHOP_TABLES].sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((t) => t.columns.map((c) => `${t.name}.${c.name}`));
    expect(described).toEqual(actual);
  });
});
