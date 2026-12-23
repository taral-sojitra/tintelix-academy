import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { SHOP_API } from "./reference";
import { createShop, matchRoute, type Shop } from "./shop";

const ask = (text: string, shop: Shop = createShop()): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return shop.handle(p.requests[0]!);
};
const json = (r: HttpResponse) => JSON.parse(r.body) as Record<string, unknown> & { data: Record<string, unknown>[]; next: string | null };
const ids = (r: HttpResponse) => json(r).data.map((x) => x.id);

describe("the shop API", () => {
  it("lists the products as JSON", () => {
    const r = ask("GET /v1/products");
    expect([r.status, r.statusText]).toEqual([200, "OK"]);
    expect(header(r.headers, "content-type")).toBe("application/json");
    const b = json(r);
    expect(b.data).toHaveLength(15);
    expect(b.data[0]).toEqual({ id: 1, name: "Wireless Earbuds", category: "Electronics", price: 2499, stock: 120 });
    expect(b.next).toBeNull();
  });

  it("keeps one category, however the query is spelled", () => {
    const r = ask("GET /v1/products?category=Books");
    expect(json(r).data.map((p) => p.name)).toEqual(["The Pragmatic Coder", "Data at Scale", "Notebook Pack"]);
    expect(ask("GET /v1/products?category=%42ooks").body).toBe(r.body);
    expect(ask("GET /v1/customers?x=a+b").body).toBe(ask("GET /v1/customers").body);
  });

  it("finds one customer's orders", () => {
    expect(ids(ask("GET /v1/customers/3/orders"))).toEqual([2, 5, 15, 19, 20, 35, 51]);
    expect(json(ask("GET /v1/customers/3"))).toEqual({ id: 3, name: "Kabir Mehta", email: "kabir.mehta@example.com", city: "Mumbai", country: "India", signed_up: "2025-02-21" });
  });

  it("gets one order with its items", () => {
    const o = json(ask("GET /v1/orders/2")) as unknown as { id: number; total: number; items: { product_id: number; quantity: number; unit_price: number }[] };
    expect(o).toMatchObject({ id: 2, customer_id: 3, ordered_at: "2026-01-14", status: "delivered", total: 7697, coupon: null });
    expect(Object.keys(o.items[0]!)).toEqual(["product_id", "quantity", "unit_price"]);
    expect(o.items.reduce((s, i) => s + i.quantity * i.unit_price, 0)).toBe(7697);
  });

  it("pages the orders 20 at a time with a cursor", () => {
    const shop = createShop();
    const p1 = ask("GET /v1/orders", shop);
    expect(ids(p1)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(json(p1).next).toBe("/v1/orders?cursor=MjA");
    const p2 = ask(`GET ${json(p1).next}`, shop);
    expect(ids(p2)).toEqual(Array.from({ length: 20 }, (_, i) => i + 21));
    const p3 = ask(`GET ${json(p2).next}`, shop);
    expect(ids(p3)).toEqual(Array.from({ length: 20 }, (_, i) => i + 41));
    expect(json(p3).next).toBeNull();
  });

  it("keeps the other query values in next", () => {
    const r = ask("GET /v1/orders?status=placed&limit=1");
    expect(json(r).data).toHaveLength(1);
    const next = new URL(json(r).next!, "http://x");
    expect([next.pathname, next.searchParams.get("status"), next.searchParams.get("limit"), !!next.searchParams.get("cursor")]).toEqual(["/v1/orders", "placed", "1", true]);
    const r2 = ask(`GET ${json(r).next}`);
    expect(json(r2).data.map((o) => o.status)).toEqual(["placed"]);
    expect(json(r2).next).toBeNull();
  });

  it("turns away a limit outside 1 to 100, and a cursor it never gave", () => {
    for (const l of ["0", "101", "ten"]) {
      const r = ask(`GET /v1/orders?limit=${l}`);
      expect(r.status).toBe(400);
      expect(json(r).detail).toMatch(/limit.*1 to 100/);
    }
    const r = ask("GET /v1/orders?cursor=zzz");
    expect(r.status).toBe(400);
    expect(json(r).detail).toBe("That cursor isn't one the shop gave out.");
  });

  it("answers a missing item with problem details", () => {
    const r = ask("GET /v1/products/99");
    expect([r.status, r.statusText]).toEqual([404, "Not Found"]);
    expect(header(r.headers, "Content-Type")).toBe("application/problem+json");
    expect(json(r)).toEqual({ type: "about:blank", title: "Not Found", status: 404, detail: "No product has id 99." });
    expect(json(ask("GET /v1/products/abc")).detail).toBe("No product has id abc.");
    expect(json(ask("GET /v1/products/{id}")).detail).toBe("No product has id {id}.");
    expect(json(ask("GET /v1/customers/0/orders")).detail).toBe("No customer has id 0.");
  });

  it("names a path it doesn't have", () => {
    expect(json(ask("GET /v1/staff")).detail).toBe("There's no /v1/staff on the shop API.");
    expect(json(ask("GET /products")).detail).toBe("There's no /products on the shop API. Every path starts with a version, like /v1/products.");
  });

  it("says which methods a path allows", () => {
    const r = ask('POST /v1/products/3\nContent-Type: application/json\n\n{"name":"x"}');
    expect([r.status, r.statusText]).toEqual([405, "Method Not Allowed"]);
    expect(header(r.headers, "Allow")).toBe("GET, HEAD");
    expect(json(r).detail).toBe("/v1/products/3 can't take a POST. It allows GET and HEAD.");
  });

  it("answers HEAD like GET, without the body", () => {
    const get = ask("GET /v1/products");
    const head = ask("HEAD /v1/products");
    expect([head.status, head.headers, head.body]).toEqual([200, get.headers, ""]);
  });

  it("gives every shop the same answers, apart from the others", () => {
    expect(ask("GET /v1/orders/7", createShop()).body).toBe(ask("GET /v1/orders/7", createShop()).body);
  });
});

describe("routes and the endpoint list", () => {
  it("matches paths to their templates", () => {
    expect(matchRoute("/v1/customers/7/orders")).toEqual({ template: "/v1/customers/{id}/orders", methods: ["GET", "HEAD"] });
    expect(matchRoute("/v1/staff")).toBeNull();
  });

  it("lists every route, and every listed endpoint routes", () => {
    for (const e of SHOP_API) {
      const m = matchRoute(e.path.replace("{id}", "1"));
      expect(m?.template, e.path).toBe(e.path);
      expect(m?.methods, e.path).toContain(e.method);
    }
    const templates = new Set(SHOP_API.map((e) => e.path));
    for (const p of ["/v1/products", "/v1/products/1", "/v1/customers", "/v1/customers/1", "/v1/customers/1/orders", "/v1/orders", "/v1/orders/1"]) expect(templates).toContain(matchRoute(p)!.template);
    expect(SHOP_API.every((e) => /^[a-z]/.test(e.does))).toBe(true);
    // Every method a route takes, HEAD aside, has its own line.
    for (const p of ["/v1/products", "/v1/customers", "/v1/customers/1"]) {
      const m = matchRoute(p)!;
      for (const method of m.methods.filter((x) => x !== "HEAD")) expect(SHOP_API.some((e) => e.path === m.template && e.method === method), `${method} ${m.template}`).toBe(true);
    }
  });
});
