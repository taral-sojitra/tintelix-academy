import type { ApiStep } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { parseRequests } from "./parse";
import { appRows, formatRequest, headerClaims, itemCount, jsonAt, runApiStep } from "./walk";

const step = (request?: string): ApiStep => ({ id: "s", tag: request ? "request" : "concept", title: "T", body: "B", summary: "S", ...(request ? { request, expect: { status: 200 } } : {}) });

describe("runApiStep", () => {
  it("sends nothing for a concept step", async () => {
    expect(await runApiStep(step())).toEqual({ kind: "none" });
  });

  it("gives the parse error of a broken request", async () => {
    expect(await runApiStep(step("get /v1/products"))).toMatchObject({ kind: "parse", line: 1, message: expect.stringContaining("capitals") });
  });

  it("sends every request in order and keeps each exchange", async () => {
    const r = await runApiStep(step("GET /v1/products/1\n###\nGET /v1/products/99"));
    expect(r.kind === "sent" && r.exchanges.map((e) => e.response.status)).toEqual([200, 404]);
  });

  it("starts from a fresh shop every time", async () => {
    const a = await runApiStep(step("GET /v1/orders?limit=100"));
    const b = await runApiStep(step("GET /v1/orders?limit=100"));
    expect(a).toEqual(b);
  });
});

describe("jsonAt", () => {
  const body = JSON.stringify({ data: [{ name: "Power Bank" }], "a/b": 1, "m~n": 2, none: null });
  it("follows RFC 6901 pointers", () => {
    expect(jsonAt(body, "/data/0/name")).toEqual({ found: true, value: "Power Bank" });
    expect(jsonAt(body, "/a~1b")).toEqual({ found: true, value: 1 });
    expect(jsonAt(body, "/m~0n")).toEqual({ found: true, value: 2 });
    expect(jsonAt(body, "/none")).toEqual({ found: true, value: null });
    expect(jsonAt(body, "")).toEqual({ found: true, value: JSON.parse(body) });
  });

  it("says when there's nothing there", () => {
    expect(jsonAt(body, "/data/1/name")).toEqual({ found: false });
    expect(jsonAt(body, "/data/x")).toEqual({ found: false });
    expect(jsonAt("not json", "/a")).toEqual({ found: false });
  });
});

describe("appRows", () => {
  it("turns a list's data into rows, columns in the order keys first appear", () => {
    expect(appRows(JSON.stringify({ data: [{ id: 1, name: "A" }, { id: 2, price: 5 }], next: null }))).toEqual({ columns: ["id", "name", "price"], rows: [[1, "A", null], [2, null, 5]] });
  });

  it("turns one object into one row, nested values as JSON text", () => {
    expect(appRows(JSON.stringify({ id: 2, items: [{ q: 1 }] }))).toEqual({ columns: ["id", "items"], rows: [[2, '[{"q":1}]']] });
    expect(appRows(JSON.stringify({ type: "about:blank", status: 404 }))).toEqual({ columns: ["type", "status"], rows: [["about:blank", 404]] });
  });

  it("has no rows for a top-level array, a scalar or text", () => {
    expect(appRows("[1,2]")).toBeNull();
    expect(appRows('"x"')).toBeNull();
    expect(appRows("")).toBeNull();
  });
});

describe("itemCount", () => {
  it("counts a list's data", () => {
    expect(itemCount(JSON.stringify({ data: [1, 2, 3] }))).toBe(3);
    expect(itemCount(JSON.stringify({ id: 1 }))).toBeNull();
    expect(itemCount("")).toBeNull();
  });
});

describe("formatRequest", () => {
  const req = (text: string) => {
    const p = parseRequests(text);
    if (!p.ok) throw new Error(p.message);
    return p.requests[0]!;
  };
  it("writes the request as the browser sends it", () => {
    expect(formatRequest(req("GET /v1/products?category=Books"), "localhost:3000")).toBe("GET /sandbox/api/v1/products?category=Books HTTP/1.1\nHost: localhost:3000");
    expect(formatRequest(req('POST /v1/customers\nContent-Type: application/json\n\n{"a":1}'))).toBe('POST /sandbox/api/v1/customers HTTP/1.1\nContent-Type: application/json\n\n{"a":1}');
  });
});

describe("headerClaims", () => {
  const reply = { status: 201, statusText: "Created", headers: [["Location", "/v1/customers/21"], ["Content-Type", "application/json"]] as [string, string][], body: "" };
  it("lists each claim the reply's headers don't bear out, names in any case", () => {
    expect(headerClaims(reply, { location: "/v1/customers/21", "Content-Type": "application/json" })).toEqual([]);
    expect(headerClaims(reply, { Location: "/v1/customers/22", ETag: '"x"' })).toEqual(['the reply\'s Location is /v1/customers/21, not /v1/customers/22', 'the reply has no ETag header (it should be "x")']);
  });
});
