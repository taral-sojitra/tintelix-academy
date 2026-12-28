import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type Shop, type ShopOptions } from "./shop";

const K: ShopOptions = { apiKeys: true };
const LIVE = "tx_live_9f2c4e7a1b";
const TEST = "tx_test_5d81c3";
const OLD = "tx_live_2b6d0e44f8";
const NEW = "tx_live_c7d23e0f85";
const sendAll = (shop: Shop, text: string): HttpResponse[] => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return p.requests.map((r) => shop.handle(r));
};
const ask = (text: string, options: ShopOptions = K) => sendAll(createShop(options), text).at(-1)!;
const withKey = (key: string, line: string) => `${line}\nX-API-Key: ${key}`;
const body = (r: HttpResponse) => JSON.parse(r.body);
const detail = (r: HttpResponse) => [r.status, body(r).detail];

describe("a shop with API keys", () => {
  it("dates the storefront's live key to the day its leaked key was revoked", () => {
    const keys: { ends_with: string; created: string; revoked: string | null }[] = body(ask(withKey(LIVE, "GET /v1/keys"))).data;
    const live = keys.find((k) => k.ends_with === LIVE.slice(-4))!;
    const leaked = keys.find((k) => k.ends_with === OLD.slice(-4))!;
    expect(live.created).toBe(leaked.revoked);
  });

  it("asks for a key, and says how", () => {
    const r = ask("GET /v1/products/3");
    expect(detail(r)).toEqual([401, "Send your app's API key in the X-API-Key header."]);
    expect(header(r.headers, "WWW-Authenticate")).toBe('ApiKey realm="shop", header="X-API-Key"');
    expect(ask("GET /v1/nowhere").status).toBe(401);
  });

  it("answers with a good key", () => {
    expect(body(ask(withKey(LIVE, "GET /v1/products/3"))).name).toBe("Power Bank");
    expect(body(ask(`GET /v1/products/3\nx-api-key: ${LIVE}`)).name).toBe("Power Bank");
  });

  it("refuses unknown and revoked keys", () => {
    expect(detail(ask(withKey("tx_live_9f2c4e7a1", "GET /v1/products/3")))).toEqual([401, "That API key isn't one the shop issued. Check you copied all of it."]);
    expect(detail(ask(withKey(OLD, "GET /v1/products/3")))).toEqual([401, "That API key was revoked on 2026-10-28. Use the key that replaced it."]);
  });

  it("refuses a key in the URL, even beside a good one in the header", () => {
    const url = [401, "Send the key in the X-API-Key header, not the URL: URLs are saved in logs and browser history."];
    expect(detail(ask(`GET /v1/products/3?api_key=${LIVE}`))).toEqual(url);
    expect(detail(ask(withKey(LIVE, `GET /v1/products/3?api_key=${LIVE}`)))).toEqual(url);
    expect(detail(ask(withKey(LIVE, `GET /v1/products?key=${LIVE}`)))).toEqual(url);
  });

  it("says who is calling and counts every call", () => {
    expect(body(ask(withKey(LIVE, "GET /v1/keys/current")))).toEqual({ id: 1, app: "Tintelix storefront server", quota: 10000, used: 1, resets_at: "2026-11-02T00:00:00Z" });
    const runs = sendAll(createShop(K), [withKey(LIVE, "GET /v1/products/3"), withKey(LIVE, "GET /v1/nowhere"), "GET /v1/products/3", withKey(OLD, "GET /v1/products/3"), withKey(LIVE, "GET /v1/keys/current")].join("\n\n###\n"));
    expect(body(runs.at(-1)!).used).toBe(3);
  });

  it("stops a key at its daily quota, without counting the refusal", () => {
    const shop = createShop(K);
    const replies = sendAll(shop, Array.from({ length: 7 }, () => withKey(TEST, "GET /v1/products/3")).join("\n\n###\n"));
    expect(replies.slice(0, 5).map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(detail(replies[5]!)).toEqual([429, "This key has used all 5 of today's requests. The quota resets at midnight UTC."]);
    expect(header(replies[5]!.headers, "Retry-After")).toBe("50400");
    expect(replies[6]!.status).toBe(429);
    expect(ask(withKey(TEST, "GET /v1/products/3")).status).toBe(200);
    expect(ask(withKey(LIVE, "GET /v1/products/3")).status).toBe(200);
  });

  it("lists, makes and revokes the app's keys", () => {
    expect(body(ask(withKey(LIVE, "GET /v1/keys")))).toEqual({
      data: [
        { id: 1, app: "Tintelix storefront server", ends_with: "7a1b", created: "2026-10-28", revoked: null },
        { id: 3, app: "Tintelix storefront server", ends_with: "44f8", created: "2025-11-12", revoked: "2026-10-28" },
      ],
      next: null,
    });
    const shop = createShop(K);
    const [made, gone, oldKey, newKey, list] = sendAll(
      shop,
      [withKey(LIVE, "POST /v1/keys"), withKey(LIVE, "DELETE /v1/keys/1"), withKey(LIVE, "GET /v1/products/3"), withKey(NEW, "GET /v1/products/3"), withKey(NEW, "GET /v1/keys")].join("\n\n###\n"),
    );
    expect(made!.status).toBe(201);
    expect(header(made!.headers, "Location")).toBe("/v1/keys/4");
    expect(body(made!)).toEqual({ id: 4, app: "Tintelix storefront server", key: NEW, ends_with: "0f85", created: "2026-11-01", revoked: null });
    expect([gone!.status, gone!.body]).toEqual([204, ""]);
    expect(detail(oldKey!)).toEqual([401, "That API key was revoked on 2026-11-01. Use the key that replaced it."]);
    expect(newKey!.status).toBe(200);
    expect(body(list!).data.map((k: { id: number; revoked: string | null }) => [k.id, k.revoked])).toEqual([[1, "2026-11-01"], [3, "2026-10-28"], [4, null]]);
  });

  it("keeps each app to its own keys", () => {
    expect(detail(ask(withKey(TEST, "DELETE /v1/keys/1")))).toEqual([404, "This app has no key with id 1."]);
    expect(body(ask(withKey(TEST, "POST /v1/keys"))).key).toBe("tx_test_c7d23e0f85");
    expect(body(ask(withKey(TEST, "GET /v1/keys"))).data.map((k: { id: number }) => k.id)).toEqual([2]);
  });

  it("leaves the plain shop as it was", () => {
    expect(ask("GET /v1/products/3", {}).status).toBe(200);
    expect(ask("GET /v1/keys", {}).status).toBe(404);
    expect(endpoints().some((e) => e.path.startsWith("/v1/keys"))).toBe(false);
  });

  it("lists the key endpoints, and documents the key", () => {
    const lines = endpoints(K).filter((e) => e.path.startsWith("/v1/keys")).map((e) => `${e.method} ${e.path}`);
    expect(lines).toEqual(["GET /v1/keys/current", "GET /v1/keys", "POST /v1/keys", "DELETE /v1/keys/{id}"]);
    for (const e of endpoints(K)) expect(matchRoute(e.path.replace("{id}", "1"), K)?.methods, `${e.method} ${e.path}`).toContain(e.method);
    const doc = openApiDocument(K) as { components: { securitySchemes: Record<string, unknown> }; security?: unknown };
    expect(doc.components.securitySchemes.apiKey).toEqual({ type: "apiKey", in: "header", name: "X-API-Key" });
    expect(doc.security).toEqual([{ apiKey: [] }]);
    expect((openApiDocument() as { security?: unknown }).security).toBeUndefined();
  });
});
