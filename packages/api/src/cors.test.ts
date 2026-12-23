import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";

const C: ShopOptions = { cors: true };
const ask = (text: string, options: ShopOptions = C): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return createShop(options).handle(p.requests[0]!);
};
const ADMIN = "https://admin.tintelix.app";
const QUIZ = "https://quiz.example";
const preflight = (path: string, origin: string, method: string, headers?: string) =>
  `OPTIONS ${path}\nOrigin: ${origin}\nAccess-Control-Request-Method: ${method}${headers ? `\nAccess-Control-Request-Headers: ${headers}` : ""}`;
const h = (r: HttpResponse, name: string) => header(r.headers, name);
const cors = (r: HttpResponse) => r.headers.filter(([k]) => /^access-control-/i.test(k));

describe("a shop with CORS", () => {
  it("lets an allowed origin read the reply", () => {
    const r = ask(`GET /v1/products/3\nOrigin: ${ADMIN}`);
    expect(r.status).toBe(200);
    expect(h(r, "Access-Control-Allow-Origin")).toBe(ADMIN);
    expect(h(r, "Access-Control-Expose-Headers")).toBe("ETag, Location");
    expect(h(r, "Vary")).toBe("Origin");
    expect(h(ask("GET /v1/products/3\nOrigin: https://shop.tintelix.app"), "Access-Control-Allow-Origin")).toBe("https://shop.tintelix.app");
  });

  it("still answers another origin, without the header that lets its page read it", () => {
    const r = ask(`GET /v1/products/3\nOrigin: ${QUIZ}`);
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body).name).toBe("Power Bank");
    expect(cors(r)).toEqual([]);
    expect(h(r, "Vary")).toBe("Origin");
    const noOrigin = ask("GET /v1/products/3");
    expect(cors(noOrigin)).toEqual([]);
    expect(h(noOrigin, "Vary")).toBeUndefined();
    expect(h(ask(`GET /v1/products/3\nOrigin: ${ADMIN}`, {}), "Access-Control-Allow-Origin")).toBeUndefined();
  });

  it("answers a preflight from an allowed origin", () => {
    const r = ask(preflight("/v1/customers/3", ADMIN, "PATCH", "content-type"));
    expect([r.status, r.body]).toEqual([204, ""]);
    expect(cors(r)).toEqual([
      ["Access-Control-Allow-Origin", ADMIN],
      ["Access-Control-Allow-Methods", "GET, HEAD, PUT, PATCH, DELETE"],
      ["Access-Control-Allow-Headers", "content-type"],
      ["Access-Control-Max-Age", "600"],
    ]);
    expect(h(r, "Vary")).toBe("Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
    expect(h(ask(preflight("/v1/customers", "https://shop.tintelix.app", "POST", "Content-Type, X-Debug")), "Access-Control-Allow-Headers")).toBe("content-type");
    expect(h(ask(preflight("/v1/reports/sales", ADMIN, "GET", "authorization")), "Access-Control-Allow-Headers")).toBe("authorization");
    expect(h(ask(preflight("/v1/products/3", ADMIN, "GET")), "Access-Control-Allow-Headers")).toBeUndefined();
  });

  it("gives no CORS headers to another origin, or for a method the path doesn't take", () => {
    for (const text of [preflight("/v1/customers/3", QUIZ, "PATCH", "content-type"), preflight("/v1/products/3", ADMIN, "DELETE"), preflight("/v1/products/3", "null", "GET")]) {
      const r = ask(text);
      expect([r.status, cors(r)], text).toEqual([204, []]);
      expect(h(r, "Vary")).toBe("Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
    }
  });

  it("answers a plain OPTIONS with the methods, and lists OPTIONS when refusing a method", () => {
    const r = ask("OPTIONS /v1/products/3");
    expect([r.status, h(r, "Allow")]).toEqual([204, "GET, HEAD, OPTIONS"]);
    expect(h(ask("DELETE /v1/products/3"), "Allow")).toBe("GET, HEAD, OPTIONS");
    expect(ask("OPTIONS /v1/products/3", {}).status).toBe(405);
    expect(ask(preflight("/v1/nowhere", ADMIN, "GET")).status).toBe(404);
  });

  it("keeps OPTIONS out of the endpoint list, like HEAD", () => {
    expect(endpoints(C)).toEqual(endpoints());
    expect(matchRoute("/v1/products/3", C)?.methods).toEqual(["GET", "HEAD", "OPTIONS"]);
  });
});
