import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SHOP_SQL } from "./seed";
import { shopData } from "./shop";

describe("shopData", () => {
  it("has the shop's rows", () => {
    const d = shopData();
    expect([d.customers.length, d.products.length, d.orders.length, d.orderItems.length, d.staff.length]).toEqual([20, 15, 60, 150, 8]);
  });

  it("keeps the SQL column names, dates as text and money as numbers", () => {
    const d = shopData();
    expect(d.customers[2]).toEqual({ id: 3, name: "Kabir Mehta", email: "kabir.mehta@example.com", city: "Mumbai", country: "India", signed_up: "2025-02-21" });
    expect(d.customers[7]!.city).toBeNull();
    expect(d.products[0]).toEqual({ id: 1, name: "Wireless Earbuds", category: "Electronics", price: 2499, stock: 120 });
    expect(d.staff[1]).toEqual({ id: 2, name: "Raj Iyer", role: "Head of Operations", manager_id: 1 });
  });

  it("gives Kabir the seven orders SQL lessons find", () => {
    const d = shopData();
    expect(d.orders.filter((o) => o.customer_id === 3).map((o) => o.id)).toEqual([2, 5, 15, 19, 20, 35, 51]);
    expect(d.orders[1]).toEqual({ id: 2, customer_id: 3, ordered_at: "2026-01-14", status: "delivered", total: 7697, coupon: null });
    const lines = d.orderItems.filter((i) => i.order_id === 2);
    expect(lines.reduce((s, i) => s + i.quantity * i.unit_price, 0)).toBe(7697);
  });

  it("hands out new arrays each time", () => {
    const a = shopData();
    const b = shopData();
    expect(a).toEqual(b);
    expect(a.customers).not.toBe(b.customers);
    expect(a.customers[0]).not.toBe(b.customers[0]);
  });

  it("leaves the SQL seed's text exactly as it was", () => {
    // The shop is generated once and never changes. A deliberate change to the seed updates this hash.
    expect(createHash("sha256").update(SHOP_SQL).digest("hex")).toBe("72e8edfd095c4fecd5d133b2006e2c623e0bb6e17b23e321889193860e6c59dc");
  });
});
