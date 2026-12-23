import { shopData } from "@tintelix/sql/shop";
import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { createShop, type Shop } from "./shop";

const send = (shop: Shop, text: string): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return shop.handle(p.requests[0]!);
};
const ask = (text: string) => send(createShop(), text);
const tag = (r: HttpResponse) => header(r.headers, "ETag")!;

describe("ETags and 304", () => {
  it("tags every 200 reply to a GET, the same in every shop", () => {
    const r = ask("GET /v1/products/3");
    expect(tag(r)).toMatch(/^"[0-9a-f]{8}"$/);
    expect(header(r.headers, "Cache-Control")).toBe("no-cache");
    expect(tag(ask("GET /v1/products/3"))).toBe(tag(r));
    expect(tag(ask("GET /v1/products/4"))).not.toBe(tag(r));
    expect(tag(ask("GET /v1/orders?status=placed"))).toMatch(/^"[0-9a-f]{8}"$/);
    expect(tag(ask("HEAD /v1/products/3"))).toBe(tag(r));
    expect(header(ask("GET /v1/products/99").headers, "ETag")).toBeUndefined();
  });

  it("answers 304 with no body when If-None-Match names the tag", () => {
    const t = tag(ask("GET /v1/products/3"));
    for (const inm of [t, `W/${t}`, `"00000000", ${t}`, "*"]) {
      const r = ask(`GET /v1/products/3\nIf-None-Match: ${inm}`);
      expect(r, inm).toEqual({ status: 304, statusText: "Not Modified", headers: [["ETag", t], ["Cache-Control", "no-cache"]], body: "" });
    }
    expect(ask('GET /v1/products/3\nIf-None-Match: "00000000"').status).toBe(200);
    expect(ask(`GET /v1/products/3\nIf-None-Match: ${t.slice(1, -1)}`).status).toBe(200);
  });

  it("gives a changed customer a new tag, so the old one gets a full reply", () => {
    const shop = createShop();
    const before = tag(send(shop, "GET /v1/customers/7"));
    send(shop, 'PATCH /v1/customers/7\nContent-Type: application/merge-patch+json\n\n{"city": "Mumbai"}');
    const after = send(shop, `GET /v1/customers/7\nIf-None-Match: ${before}`);
    expect(after.status).toBe(200);
    expect(tag(after)).not.toBe(before);
    expect(JSON.parse(after.body).city).toBe("Mumbai");
  });
});

describe("GET /v1/reports/sales", () => {
  const detail = (r: HttpResponse) => JSON.parse(r.body).detail;

  it("asks who you are when there's no token", () => {
    const r = ask("GET /v1/reports/sales");
    expect([r.status, r.statusText, header(r.headers, "WWW-Authenticate"), detail(r)]).toEqual([401, "Unauthorized", 'Bearer realm="shop"', "Sign in first: send Authorization: Bearer and your token."]);
    expect(detail(ask("GET /v1/reports/sales\nAuthorization: staff-token"))).toBe("Send the token as Authorization: Bearer <token>.");
    expect(detail(ask("GET /v1/reports/sales\nAuthorization: Bearer nope"))).toBe("That token isn't one the shop gave out.");
  });

  it("knows a customer from staff", () => {
    const r = ask("GET /v1/reports/sales\nAuthorization: Bearer kabir-token");
    expect([r.status, r.statusText, detail(r)]).toEqual([403, "Forbidden", "This report is for staff, and Kabir Mehta is signed in as a customer."]);
  });

  it("gives staff each month's orders and revenue, cancelled orders left out", () => {
    const r = ask("GET /v1/reports/sales\nAuthorization: bearer staff-token");
    expect(r.status).toBe(200);
    const { data, next } = JSON.parse(r.body) as { data: { month: string; orders: number; revenue: number }[]; next: null };
    const kept = shopData().orders.filter((o) => o.status !== "cancelled");
    expect(next).toBeNull();
    expect(data.map((m) => m.month)).toEqual([...new Set(kept.map((o) => o.ordered_at.slice(0, 7)))].sort());
    expect(data.reduce((s, m) => s + m.orders, 0)).toBe(kept.length);
    expect(data.reduce((s, m) => s + m.revenue, 0)).toBe(kept.reduce((s, o) => s + o.total, 0));
    expect(Object.keys(data[0]!)).toEqual(["month", "orders", "revenue"]);
  });
});
