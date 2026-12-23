import type { ApiStep, ApiTask } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { checkApiTask } from "./check";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { endpoints, SHOP_API } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";
import { runApiStep } from "./walk";

const V: ShopOptions = { versioning: true };
const ask = (text: string, options?: ShopOptions): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return createShop(options).handle(p.requests[0]!);
};
const body = (r: HttpResponse) => JSON.parse(r.body);

describe("a shop with versioning", () => {
  it("has no /v2 unless the lesson asks for it", () => {
    const r = ask("GET /v2/products/1");
    expect(r.status).toBe(404);
    expect(body(r).detail).toBe("There's no /v2/products/1 on the shop API.");
    expect(matchRoute("/v2/products")).toBeNull();
    expect(matchRoute("/v2/products", V)).toEqual({ template: "/v2/products", methods: ["GET", "HEAD"] });
  });

  it("serves v2 products with the price in paise", () => {
    expect(body(ask("GET /v2/products/1", V))).toEqual({ id: 1, name: "Wireless Earbuds", category: "Electronics", price: { amount: 249900, currency: "INR" }, stock: expect.any(Number) });
    expect(Object.keys(body(ask("GET /v2/products/1", V)))).toEqual(Object.keys(body(ask("GET /v1/products/1", V))));
    expect(body(ask("GET /v2/products/99", V)).detail).toBe("No product has id 99.");
  });

  it("filters, sorts and pages v2 like v1", () => {
    const v1 = body(ask("GET /v1/products?category=Electronics&sort=-price&limit=2", V));
    const v2 = body(ask("GET /v2/products?category=Electronics&sort=-price&limit=2", V));
    expect(v2.data.map((p: { id: number }) => p.id)).toEqual(v1.data.map((p: { id: number }) => p.id));
    expect(v2.data[0].price).toEqual({ amount: 599900, currency: "INR" });
    expect(v2.next).toBe(v1.next.replace("/v1/", "/v2/"));
    expect(body(ask(`GET ${v2.next}`, V)).data.map((p: { id: number }) => p.id)).toEqual(body(ask(`GET ${v1.next}`, V)).data.map((p: { id: number }) => p.id));
    expect(body(ask("GET /v2/products?sort=cost", V)).detail).toBe("sort must be one of: id, -id, name, -name, price, -price.");
  });

  it("takes v2's price filters in paise, like its prices", () => {
    const ids = (r: HttpResponse) => body(r).data.map((p: { id: number }) => p.id);
    expect(ids(ask("GET /v2/products?max_price=49900", V))).toEqual(ids(ask("GET /v1/products?max_price=499", V)));
    expect(ids(ask("GET /v2/products?min_price=300000", V))).toEqual([2, 4]);
    expect(body(ask("GET /v2/products?max_price=cheap", V)).detail).toBe("max_price must be a number, like 100000.");
  });

  it("marks v1 products deprecated, pointing at v2", () => {
    const list = ask("GET /v1/products", V);
    expect(header(list.headers, "Deprecation")).toBe("@1793491200");
    expect(header(list.headers, "Sunset")).toBe("Wed, 30 Jun 2027 23:59:59 GMT");
    expect(header(list.headers, "Link")).toBe('</v2/products>; rel="successor-version"');
    expect(header(ask("GET /v1/products/3", V).headers, "Link")).toBe('</v2/products/3>; rel="successor-version"');
    expect(header(ask("HEAD /v1/products/3", V).headers, "Deprecation")).toBe("@1793491200");
    for (const r of [ask("GET /v1/products"), ask("GET /v1/products/3"), ask("GET /v1/customers/3", V), ask("GET /v2/products/3", V)]) {
      expect(header(r.headers, "Deprecation")).toBeUndefined();
      expect(header(r.headers, "Link")).toBeUndefined();
    }
  });

  it("keeps v1's bodies and ETags as they were", () => {
    expect(ask("GET /v1/products/3", V).body).toBe(ask("GET /v1/products/3").body);
    expect(header(ask("GET /v1/products/3", V).headers, "ETag")).toBe('"b75da9e8"');
  });

  it("gives the hint about versions only to paths with none", () => {
    expect(body(ask("GET /v2/customers", V)).detail).toBe("There's no /v2/customers on the shop API.");
    expect(body(ask("GET /v3/products", V)).detail).toBe("There's no /v3/products on the shop API.");
    expect(body(ask("GET /products", V)).detail).toBe("There's no /products on the shop API. Every path starts with a version, like /v1/products.");
  });

  it("lists v2 in the endpoints only for a shop with versioning", () => {
    const v2 = endpoints(V).filter((e) => e.path.startsWith("/v2/"));
    expect(v2).toEqual([
      { method: "GET", path: "/v2/products", does: "lists the products, prices in paise", note: expect.any(String) },
      { method: "GET", path: "/v2/products/{id}", does: "gets one product, its price in paise" },
    ]);
    expect(SHOP_API).toEqual(endpoints());
    expect(SHOP_API.some((e) => e.path.startsWith("/v2/"))).toBe(false);
    for (const e of endpoints(V)) {
      const m = matchRoute(e.path.replace("{id}", "1"), V);
      expect(m?.template, e.path).toBe(e.path);
      expect(m?.methods, e.path).toContain(e.method);
    }
  });

  it("names each list's query parameters in its endpoint line", () => {
    const line = (path: string) => endpoints().find((e) => e.method === "GET" && e.path === path)!.note;
    expect(line("/v1/products")).toBe("Filters: category, q, min_price, max_price, in_stock. Pages with sort, limit, cursor or offset.");
    expect(line("/v1/customers/{id}/orders")).toBe("Pages with sort, limit, cursor or offset.");
  });
});

describe("runners take the lesson's shop", () => {
  const task: ApiTask = { id: "v2", prompt: "Get product 1 from v2.", hint: "Use /v2.", starter: "GET /v1/products/1", solution: "GET /v2/products/1" };

  it("checks a task on versioning shops", async () => {
    expect((await checkApiTask(task, "GET /v2/products/1", undefined, V)).feedback).toEqual({ ok: true });
    expect((await checkApiTask(task, "GET /v1/products/1", undefined, V)).feedback).toMatchObject({ ok: false, kind: "path" });
    expect((await checkApiTask({ ...task, solution: "GET /v1/products/1" }, "GET /v2/products/1", undefined, V)).feedback.ok).toBe(false);
  });

  it("names a v2 endpoint by its line", async () => {
    const f = (await checkApiTask({ ...task, solution: "GET /v2/products" }, "GET /v2/products/1", undefined, V)).feedback;
    expect(f).toMatchObject({ kind: "path", message: "Your request went to GET /v2/products/{id}, which gets one product, its price in paise. This task needs the endpoint that lists the products, prices in paise." });
  });

  it("sends a walk step to a versioning shop", async () => {
    const step: ApiStep = { id: "v2", tag: "request", title: "v2", body: "v2", request: "GET /v2/products/1", expect: { status: 200 }, summary: "Product 1 from v2." };
    const run = await runApiStep(step, undefined, V);
    expect(run.kind === "sent" && run.exchanges[0]!.response.status).toBe(200);
    const plain = await runApiStep(step);
    expect(plain.kind === "sent" && plain.exchanges[0]!.response.status).toBe(404);
  });
});
