import { describe, expect, it } from "vitest";
import { builtByBrowser, parseRequests, requestFromParts, type Parsed } from "./parse";

const one = (text: string) => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(`didn't parse: line ${p.line}: ${p.message}`);
  expect(p.requests).toHaveLength(1);
  return p.requests[0]!;
};
const fails = (text: string): Extract<Parsed, { ok: false }> => {
  const p = parseRequests(text);
  if (p.ok) throw new Error("parsed, but shouldn't have");
  return p;
};

describe("parseRequests", () => {
  it("reads a request line", () => {
    expect(one("GET /v1/products")).toEqual({ method: "GET", target: "/v1/products", path: "/v1/products", query: [], headers: [], body: "", line: 1 });
  });

  it("accepts the protocol after the path", () => {
    for (const v of ["HTTP/1.1", "HTTP/2", "HTTP/3"]) expect(one(`GET /v1/products/3 ${v}`).target).toBe("/v1/products/3");
  });

  it("strips a full URL and the sandbox base down to the shop's path", () => {
    for (const t of ["https://shop.example/sandbox/api/v1/products?category=Books", "/sandbox/api/v1/products?category=Books", "http://localhost:3000/v1/products?category=Books"]) {
      const r = one(`GET ${t}`);
      expect(r.target).toBe("/v1/products?category=Books");
      expect(r.path).toBe("/v1/products");
      expect(r.query).toEqual([["category", "Books"]]);
    }
  });

  it("drops a trailing slash from the path but keeps the target as written", () => {
    const r = one("GET /v1/products/");
    expect(r.path).toBe("/v1/products");
    expect(r.target).toBe("/v1/products/");
    expect(one("GET /").path).toBe("/");
  });

  it("resolves a path the way the browser's fetch does: dot segments, backslashes and a #fragment", () => {
    expect(one("GET /v1/products/./5")).toMatchObject({ path: "/v1/products/5", target: "/v1/products/5" });
    expect(one("GET /v1/products/5#reviews")).toMatchObject({ path: "/v1/products/5", target: "/v1/products/5" });
    expect(one("GET /v1\\products")).toMatchObject({ path: "/v1/products", target: "/v1/products" });
    expect(one("GET /v1/products/{id}")).toMatchObject({ path: "/v1/products/%7Bid%7D" });
  });

  it("can't climb out of the shop API with ..", () => {
    expect(one("GET /../../sql/select")).toMatchObject({ path: "/sql/select", target: "/sql/select" });
    expect(one("GET /sandbox/api/../x")).toMatchObject({ path: "/sandbox/x", target: "/sandbox/x" });
  });

  it("reads a target the same as the browser forwards it, so Node and the page agree", () => {
    for (const t of ["/v1/products/./5", "/v1/products/5#x", "/v1\\products", "/v1/products/{id}", "/../v1/products", "/v1/products/?category=%42ooks&x=a+b", "//elsewhere.example/v1/products"]) {
      const r = one(`GET ${t}`);
      const forwarded = requestFromParts("GET", `http://localhost:3123/sandbox/api${r.target}`, [], "");
      expect({ path: forwarded.path, target: forwarded.target, query: forwarded.query }, t).toEqual({ path: r.path, target: r.target, query: r.query });
    }
  });

  it("decodes the query the way a server does", () => {
    expect(one("GET /v1/products?category=%42ooks&x=a+b&flag").query).toEqual([["category", "Books"], ["x", "a b"], ["flag", ""]]);
  });

  it("reads headers and a body after a blank line", () => {
    const r = one('POST /v1/customers\nContent-Type: application/json\n\n{"name":"Asha"}\n\n');
    expect(r.headers).toEqual([["Content-Type", "application/json"]]);
    expect(r.body).toBe('{"name":"Asha"}');
  });

  it("keeps a body's own lines and blank lines", () => {
    expect(one('POST /v1/customers\nContent-Type: application/json\n\n{\n  "name": "Asha"\n\n}').body).toBe('{\n  "name": "Asha"\n\n}');
  });

  it("skips comments and blank lines before the request", () => {
    const r = one("\n# product three\n// still a comment\nGET /v1/products/3\n# not a header\nAccept: application/json");
    expect(r.line).toBe(4);
    expect(r.headers).toEqual([["Accept", "application/json"]]);
  });

  it("reads Windows line endings like any others", () => {
    const r = one('POST /v1/customers\r\nContent-Type: application/json\r\n\r\n{"name":"Asha"}\r\n');
    expect(r.headers).toEqual([["Content-Type", "application/json"]]);
    expect(r.body).toBe('{"name":"Asha"}');
  });

  it("splits requests at ###, counting lines through the whole text", () => {
    const p = parseRequests("GET /v1/products/1\n\n###\nGET /v1/products/2\n### again\n\nGET /v1/products/3\n###\n");
    expect(p.ok && p.requests.map((r) => [r.target, r.line])).toEqual([["/v1/products/1", 1], ["/v1/products/2", 4], ["/v1/products/3", 7]]);
  });

  it("asks for a request when there isn't one", () => {
    for (const t of ["", "  \n\n", "# only a comment"]) expect(fails(t)).toMatchObject({ line: 1, message: expect.stringContaining("Write a request") });
  });

  it("wants methods in capitals", () => {
    expect(fails("get /v1/products")).toMatchObject({ line: 1, message: expect.stringContaining("Methods are written in capitals: GET") });
  });

  it("wants a method, a space and a path", () => {
    expect(fails("GET").message).toContain("a method, a space and a path");
  });

  it("says how to write a space inside a path", () => {
    const space = "The path ends at the first space. Write a space inside it as %20, like ?q=water%20bottle.";
    expect(fails("GET /v1/products?q=water bottle")).toEqual({ ok: false, line: 1, message: space });
    expect(fails("GET /v1/products extra words").message).toBe(space);
    expect(fails("GET /v1/products HTTP/1.0").message).toBe("Use HTTP/1.1, HTTP/2 or HTTP/3 after the path, or leave the version off.");
  });

  it("wants the path to start with /", () => {
    expect(fails("GET products").message).toContain("The path starts with /");
  });

  it("says to leave a blank line before a body typed under the headers", () => {
    expect(fails('POST /v1/customers\nContent-Type: application/json\n{"name":"Asha"}')).toMatchObject({
      line: 3,
      message: expect.stringMatching(/isn't a header.*Leave a blank line before the body/),
    });
  });

  it("refuses a body on GET and HEAD, which browsers can't send", () => {
    for (const m of ["GET", "HEAD"]) {
      const f = fails(`${m} /v1/products\n\n{"a":1}`);
      expect(f.message).toContain(`A ${m} request can't carry a body`);
      expect(f.message).toContain("query string");
    }
  });

  it("refuses the methods browsers won't send", () => {
    for (const m of ["TRACE", "CONNECT", "TRACK"]) expect(fails(`${m} /v1/products`).message).toContain(`Browsers won't send ${m}`);
  });

  it("refuses header values that aren't plain ASCII", () => {
    expect(fails("GET /v1/products\nX-Name: Ásha")).toMatchObject({ line: 2, message: expect.stringContaining("plain ASCII") });
  });

  it("refuses headers browsers set themselves", () => {
    expect(fails("GET /v1/products\nHost: shop.example")).toEqual({ ok: false, line: 2, message: "Browsers set Host themselves, so they won't send yours: leave it out." });
    for (const h of ["Content-Length", "cookie", "Connection", "Sec-Fetch-Mode", "Proxy-Authorization"])
      expect(fails(`GET /v1/products\n${h}: x`).message, h).toBe(`Browsers set ${h} themselves, so they won't send yours: leave it out.`);
  });

  it("takes the headers a browser writes for CORS, so a lesson can show them", () => {
    const p = parseRequests("OPTIONS /v1/customers/3\nOrigin: https://admin.tintelix.app\nAccess-Control-Request-Method: PATCH\nAccess-Control-Request-Headers: content-type");
    expect(p.ok && p.requests[0]!.headers).toEqual([
      ["Origin", "https://admin.tintelix.app"],
      ["Access-Control-Request-Method", "PATCH"],
      ["Access-Control-Request-Headers", "content-type"],
    ]);
    const built = (text: string) => {
      const q = parseRequests(text);
      return q.ok && builtByBrowser(q.requests[0]!);
    };
    expect(built("GET /v1/products\norigin: https://quiz.example")).toBe(true);
    expect(built("OPTIONS /v1/products\nAccess-Control-Request-Method: GET")).toBe(true);
    expect(built("GET /v1/products\nAccept: application/json")).toBe(false);
  });

  it("names the versions it takes", () => {
    for (const v of ["HTTP/1.0", "http/1.1"]) expect(fails(`GET /v1/products/5 ${v}`).message).toBe("Use HTTP/1.1, HTTP/2 or HTTP/3 after the path, or leave the version off.");
  });

  it("sends at most 20 requests", () => {
    expect(fails(Array.from({ length: 21 }, (_, i) => `GET /v1/products/${i + 1}`).join("\n###\n")).message).toContain("at most 20 requests");
  });
});
