import { shopData } from "@tintelix/sql/shop";
import { describe, expect, it } from "vitest";
import type { HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { LIST_PARAMS } from "./params";
import { createShop, type Shop } from "./shop";

const send = (shop: Shop, text: string): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return shop.handle(p.requests[0]!);
};
const ask = (text: string) => send(createShop(), text);
type List = { data: Record<string, unknown>[]; next: string | null };
const list = (r: HttpResponse) => JSON.parse(r.body) as List;
const names = (r: HttpResponse) => list(r).data.map((x) => x.name);
const ids = (r: HttpResponse) => list(r).data.map((x) => x.id);
const detail = (r: HttpResponse) => [r.status, JSON.parse(r.body).detail];

describe("filters", () => {
  it("filters products by category, name, price and stock", () => {
    expect(names(ask("GET /v1/products?category=Electronics&max_price=2000"))).toEqual(["Power Bank", "USB-C Cable"]);
    expect(names(ask("GET /v1/products?q=WATER%20bottle"))).toEqual(["Steel Water Bottle"]);
    expect(names(ask("GET /v1/products?q=water+bottle"))).toEqual(["Steel Water Bottle"]);
    expect(names(ask("GET /v1/products?in_stock=false"))).toEqual(["Spice Box"]);
    expect(names(ask("GET /v1/products?min_price=3000"))).toEqual(["Smart Watch", "Bluetooth Speaker"]);
  });

  it("filters customers by city and country, orders by customer", () => {
    expect(names(ask("GET /v1/customers?city=Mumbai"))).toEqual(["Kabir Mehta", "Riya Sen"]);
    expect(names(ask("GET /v1/customers?country=UK"))).toEqual(["Leela Bose"]);
    expect(ids(ask("GET /v1/orders?customer_id=3"))).toEqual([2, 5, 15, 19, 20, 35, 51]);
  });

  it("reads numbers strictly, so nothing filters on NaN", () => {
    expect(names(ask("GET /v1/products?max_price=499.50"))).toEqual(["USB-C Cable", "Notebook Pack", "Skipping Rope"]);
    expect(names(ask("GET /v1/products?max_price=-1"))).toEqual([]);
    expect(detail(ask("GET /v1/products?max_price=1e3"))).toEqual([400, "max_price must be a number, like 1000."]);
    expect(detail(ask("GET /v1/products?max_price=cheap"))).toEqual([400, "max_price must be a number, like 1000."]);
    expect(detail(ask("GET /v1/orders?customer_id=3.5"))).toEqual([400, "customer_id must be a whole number, like 3."]);
    expect(detail(ask("GET /v1/products?in_stock=yes"))).toEqual([400, "in_stock must be true or false."]);
  });

  it("ignores parameters it doesn't know", () => {
    expect(list(ask("GET /v1/products?categry=Books")).data).toHaveLength(15);
  });
});

describe("sorting", () => {
  it("sorts by a key, - for highest first", () => {
    expect(names(ask("GET /v1/products?category=Electronics&sort=-price"))[0]).toBe("Smart Watch");
    expect(names(ask("GET /v1/products?category=Electronics&sort=name"))[0]).toBe("Bluetooth Speaker");
    expect(ids(ask("GET /v1/customers?sort=-id&limit=3"))).toEqual([20, 19, 18]);
    expect(ids(ask("GET /v1/orders?sort=-total&limit=1"))).toHaveLength(1);
  });

  it("names the sort values a list takes", () => {
    expect(detail(ask("GET /v1/products?sort=cost"))).toEqual([400, "sort must be one of: id, -id, name, -name, price, -price."]);
    expect(detail(ask("GET /v1/customers?sort=price"))).toEqual([400, "sort must be one of: id, -id, name, -name, signed_up, -signed_up."]);
  });

  it("pages a sort with ties without skipping or repeating", () => {
    const shop = createShop();
    const seen: unknown[] = [];
    let next: string | null = "/v1/products?sort=price&limit=2";
    while (next) {
      const r = list(send(shop, `GET ${next}`));
      seen.push(...r.data.map((p) => p.id));
      next = r.next;
    }
    const want = [...shopData().products].sort((a, b) => a.price - b.price || a.id - b.id).map((p) => p.id);
    expect(seen).toEqual(want);
  });
});

describe("paging", () => {
  it("pages by offset, with next moving the offset on", () => {
    const r = ask("GET /v1/orders?limit=5&offset=5");
    expect(ids(r)).toEqual([6, 7, 8, 9, 10]);
    expect(list(r).next).toBe("/v1/orders?limit=5&offset=10");
    expect(list(ask("GET /v1/orders?limit=5&offset=55")).next).toBeNull();
    expect(detail(ask("GET /v1/orders?offset=-1"))).toEqual([400, "offset must be a whole number, 0 or more."]);
  });

  it("keeps PR 1's cursors for the default order", () => {
    expect(list(ask("GET /v1/orders")).next).toBe("/v1/orders?cursor=MjA");
    expect(ids(ask("GET /v1/orders?cursor=MjA"))[0]).toBe(21);
  });

  it("shows why offset repeats an item when a new one arrives, and a cursor doesn't", () => {
    const shop = createShop();
    const first = send(shop, "GET /v1/customers?sort=-id&limit=5");
    expect(ids(first)).toEqual([20, 19, 18, 17, 16]);
    send(shop, 'POST /v1/customers\nContent-Type: application/json\n\n{"name": "Asha Rao", "email": "asha.rao@example.com"}');
    expect(ids(send(shop, "GET /v1/customers?sort=-id&limit=5&offset=5"))[0]).toBe(16);
    expect(ids(send(shop, `GET ${list(first).next}`))).toEqual([15, 14, 13, 12, 11]);
  });

  it("refuses a cursor for another sort, or beside an offset", () => {
    const next = list(ask("GET /v1/customers?sort=-id&limit=5")).next!;
    const cursor = new URL(next, "http://x").searchParams.get("cursor")!;
    expect(detail(ask(`GET /v1/customers?sort=name&cursor=${cursor}`))).toEqual([400, "That cursor belongs to a list sorted by -id. Keep the same sort when you follow it."]);
    expect(detail(ask("GET /v1/orders?cursor=MjA&offset=5"))).toEqual([400, "Use cursor or offset, not both."]);
    expect(detail(ask("GET /v1/orders?cursor=MjA&sort=-id"))).toEqual([400, "That cursor belongs to a list sorted by id. Keep the same sort when you follow it."]);
  });
});

describe("next links", () => {
  it("are the same however the request orders its query", () => {
    expect(list(ask("GET /v1/customers?limit=3&sort=-id")).next).toBe(list(ask("GET /v1/customers?sort=-id&limit=3")).next);
    expect(list(ask("GET /v1/products?limit=3&sort=-price&category=Books")).next).toBeNull();
    expect(list(ask("GET /v1/products?limit=2&sort=-price&category=Electronics")).next).toMatch(/^\/v1\/products\?category=Electronics&sort=-price&limit=2&cursor=/);
    expect(list(ask("GET /v1/orders?offset=5&limit=5")).next).toBe("/v1/orders?limit=5&offset=10");
  });

  it("keep unknown parameters, and leave out the default sort", () => {
    expect(list(ask("GET /v1/orders?limit=10&sort=id")).next).toBe(list(ask("GET /v1/orders?limit=10")).next);
    expect(list(ask("GET /v1/orders?debug=1&limit=10")).next).toBe("/v1/orders?limit=10&debug=1&cursor=MTA");
  });
});

describe("LIST_PARAMS", () => {
  it("describes each list's parameters once", () => {
    expect(Object.keys(LIST_PARAMS)).toEqual(["/v1/products", "/v1/customers", "/v1/orders", "/v1/customers/{id}/orders", "/v1/me/orders", "/v2/products"]);
    for (const [t, ps] of Object.entries(LIST_PARAMS)) {
      expect(new Set(ps.map((p) => p.name)).size, t).toBe(ps.length);
      expect(ps.map((p) => p.name).slice(-4), t).toEqual(["sort", "limit", "cursor", "offset"]);
    }
  });
});
