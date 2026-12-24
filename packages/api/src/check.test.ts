import type { ApiTask } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { bodyDiff, checkApiTask, compareHeaders, direct, problemDetail, type Send } from "./check";
import type { HttpResponse } from "./http";

const task = (solution: string, more: Partial<ApiTask> = {}): ApiTask => ({ id: "t", prompt: "Do it.", starter: "GET /v1/products/1", hint: "H.", solution, ...more });
const fb = async (t: ApiTask, input: string) => (await checkApiTask(t, input)).feedback;

describe("checkApiTask", () => {
  it("passes the solution itself", async () => {
    const r = await checkApiTask(task("GET /v1/products/5"), "GET /v1/products/5");
    expect(r.feedback).toEqual({ ok: true });
    expect(r.exchanges).toHaveLength(1);
    expect(r.exchanges[0]!.response.status).toBe(200);
  });

  it("names the line a request fails to parse on", async () => {
    const f = await fb(task("GET /v1/products/5"), "get /v1/products/5");
    expect(f).toMatchObject({ ok: false, kind: "parse" });
    expect(!f.ok && f.message).toMatch(/^Line 1: Methods are written in capitals/);
    expect((await checkApiTask(task("GET /v1/products/5"), "get /v1/products/5")).exchanges).toEqual([]);
  });

  it("describes a different endpoint without giving the path away", async () => {
    expect(await fb(task("GET /v1/customers/2/orders"), "GET /v1/products/2")).toEqual({
      ok: false,
      kind: "path",
      message: "Your request went to GET /v1/products/{id}, which gets one product. This task needs the endpoint that lists one customer's orders.",
    });
  });

  it("says which methods a path takes when the request used another", async () => {
    expect(await fb(task("GET /v1/products/5"), "POST /v1/customers/2/orders")).toEqual({
      ok: false,
      kind: "path",
      message: "Your request went to POST /v1/customers/{id}/orders, which only takes GET and HEAD. This task needs the endpoint that gets one product.",
    });
  });

  it("quotes the shop's 404 for a path it doesn't have", async () => {
    expect(await fb(task("GET /v1/products/5"), "GET /v1/staff")).toEqual({
      ok: false,
      kind: "path",
      message: "The shop answered 404: There's no /v1/staff on the shop API. Its endpoints are listed under Shop API.",
    });
  });

  it("says to put a real id where the endpoint list shows {id}", async () => {
    expect(await fb(task("GET /v1/products/5"), "GET /v1/products/{id}")).toEqual({
      ok: false,
      kind: "path",
      message: "{id} in the endpoint list stands for an id: put a real one in its place, like /v1/products/3.",
    });
    expect(!(await fb(task("GET /v1/customers/2/orders"), "GET /v1/customers/{id}/orders")).ok && "path").toBe("path");
  });

  it("judges a path written with ./ or a #fragment by where it really goes", async () => {
    expect(await fb(task("GET /v1/products/5"), "GET /v1/products/./5")).toEqual({ ok: true });
    expect(await fb(task("GET /v1/products/5"), "GET /v1/products/5#reviews")).toEqual({ ok: true });
  });

  it("names the method the task needs", async () => {
    expect(await fb(task("GET /v1/products/5"), "HEAD /v1/products/5")).toEqual({ ok: false, kind: "method", message: "This task needs a GET; your request sent HEAD." });
  });

  it("wants the request headers the task names, in any case", async () => {
    const t = task("GET /v1/products/5\nIdempotency-Key: a1", { sends: ["Idempotency-Key"] });
    expect(await fb(t, "GET /v1/products/5")).toEqual({ ok: false, kind: "header", message: "Your request has no Idempotency-Key header." });
    expect(await fb(t, "GET /v1/products/5\nidempotency-key: a1")).toEqual({ ok: true });
  });

  it("gives both statuses and the shop's reason", async () => {
    expect(await fb(task("GET /v1/products/5"), "GET /v1/products/99")).toEqual({
      ok: false,
      kind: "status",
      message: "The shop answered 404 Not Found; the task's request gets 200 OK. It said: No product has id 99.",
    });
  });

  it("points at a header the solution sends when the statuses differ", async () => {
    const f = await fb(task("GET /v1/products/5\nX-Test: 1"), "GET /v1/products/99");
    expect(!f.ok && f.kind).toBe("status");
    expect(!f.ok && f.message).toMatch(/Your request has no X-Test header, and the task's request sends one\.$/);
  });

  it("tells two bodiless 304s apart by their ETags", async () => {
    const t = task('GET /v1/products/5\nIf-None-Match: "afc470b8"');
    expect(await fb(t, 'GET /v1/products/3\nIf-None-Match: "b75da9e8"')).toEqual({ ok: false, kind: "reply-header", message: 'The reply\'s ETag header is "b75da9e8"; it should be "afc470b8".' });
    expect(await fb(t, 'GET /v1/products/5\nIf-None-Match: W/"afc470b8"')).toEqual({ ok: true });
  });

  it("shows how the body differs, line by line", async () => {
    const f = await fb(task("GET /v1/products/5"), "GET /v1/products/4");
    expect(f).toMatchObject({ ok: false, kind: "body", message: "The reply isn't the one the task wants: lines marked − should come back, lines marked + came back instead." });
    expect(!f.ok && f.diff).toEqual(expect.arrayContaining([{ op: "-", text: '  "id": 5,' }, { op: "+", text: '  "id": 4,' }]));
  });

  it("judges the write, not the reads a learner sends after it to check it", async () => {
    const patch = 'PATCH /v1/customers/2\nContent-Type: application/merge-patch+json\n\n{"city": "Vadodara"}';
    const t = task(patch, { verify: "GET /v1/customers/2" });
    expect(await fb(t, `${patch}\n\n###\nGET /v1/customers/2`)).toEqual({ ok: true });
    expect(await fb(t, `PUT /v1/customers/2\nContent-Type: application/json\n\n{"name": "Diya Patel", "email": "diya.patel@example.com", "city": "Vadodara"}\n\n###\nGET /v1/customers/2`)).toEqual({
      ok: false,
      kind: "method",
      message: "This task needs a PATCH; your request sent PUT.",
    });
    expect(await fb(t, "GET /v1/customers/2")).toMatchObject({ kind: "method", message: "This task needs a PATCH; your request sent GET." });
    const post = 'POST /v1/customers\nContent-Type: application/json\n\n{"name": "Neel Kapoor", "email": "neel.kapoor@example.com"}';
    expect(await fb(task(post, { headers: ["Location"] }), `${post}\n\n###\nGET /v1/customers/21`)).toEqual({ ok: true });
    // A task whose own solution ends with a read still compares the last exchange.
    expect(await fb(task(`${post}\n\n###\nGET /v1/customers/21`), post)).toMatchObject({ ok: false, kind: "path" });
  });

  it("checks the value of an Accept or If-None-Match header a task asks for", async () => {
    const accept = task("GET /v1/orders/2\nAccept: application/json", { sends: ["Accept"] });
    expect(await fb(accept, "GET /v1/orders/2\nAccept: */*")).toEqual({ ok: false, kind: "header", message: "Your request's Accept header is */*, which isn't what this task asks for." });
    expect(await fb(accept, "GET /v1/orders/2\nAccept: text/html, application/json")).toMatchObject({ ok: false, kind: "header" });
    expect(await fb(accept, "GET /v1/orders/2\naccept: APPLICATION/JSON;q=1")).toEqual({ ok: true });
    const inm = task('GET /v1/products/5\nIf-None-Match: "afc470b8"', { sends: ["If-None-Match"] });
    expect(await fb(inm, "GET /v1/products/5\nIf-None-Match: *")).toMatchObject({ ok: false, kind: "header", message: "Your request's If-None-Match header is *, which isn't what this task asks for." });
    expect(await fb(inm, 'GET /v1/products/5\nIf-None-Match: W/"afc470b8"')).toEqual({ ok: true });
    // Other headers need only be there: a task can't know which key a learner picks.
    expect(await fb(task("GET /v1/products/5\nIdempotency-Key: a1", { sends: ["Idempotency-Key"] }), "GET /v1/products/5\nIdempotency-Key: zz")).toEqual({ ok: true });
  });

  it("compares the last of several requests", async () => {
    const r = await checkApiTask(task("GET /v1/products/5"), "GET /v1/products/1\n###\nGET /v1/products/5");
    expect(r.feedback).toEqual({ ok: true });
    expect(r.exchanges).toHaveLength(2);
  });

  it("checks the shop afterwards with the task's verify request", async () => {
    expect(await fb(task("GET /v1/products/5", { verify: "GET /v1/products/5" }), "GET /v1/products/5")).toEqual({ ok: true });
  });

  it("says when the reply is right but the shop afterwards isn't", async () => {
    // A send that leaves the learner's shop changed: the verify request, sent straight to that shop, sees the change.
    const changing: Send = async (shop, req) => {
      const res = shop.handle(req);
      const before = shop.handle.bind(shop);
      shop.handle = (r) => (r.path === "/v1/products/5" ? { ...before(r), body: JSON.stringify({ id: 5, name: "Changed" }) } : before(r));
      return res;
    };
    const r = await checkApiTask(task("GET /v1/products/5", { verify: "GET /v1/products/5" }), "GET /v1/products/5", changing);
    expect(r.feedback).toMatchObject({ ok: false, kind: "after", message: "The reply looks right, but the shop isn't the same afterwards: GET /v1/products/5 gets a different answer." });
    expect(!r.feedback.ok && r.feedback.diff).toEqual(expect.arrayContaining([{ op: "+", text: '  "name": "Changed"' }]));
  });

  it("sends only the learner's requests through send", async () => {
    let calls = 0;
    const spy: Send = async (shop, req) => {
      calls++;
      return direct(shop, req);
    };
    await checkApiTask(task("GET /v1/products/5", { verify: "GET /v1/products/5" }), "GET /v1/products/1\n###\nGET /v1/products/5", spy);
    expect(calls).toBe(2);
  });
});

describe("compareHeaders", () => {
  const res = (headers: [string, string][]): HttpResponse => ({ status: 201, statusText: "Created", headers, body: "" });
  it("says which reply header is wrong or missing", () => {
    expect(compareHeaders(["Location"], res([["Location", "/a"]]), res([["Location", "/b"]]))).toBe("The reply's Location header is /b; it should be /a.");
    expect(compareHeaders(["Location"], res([["Location", "/a"]]), res([]))).toBe("The reply has no Location header; it should be /a.");
    expect(compareHeaders(["location"], res([["Location", "/a"]]), res([["LOCATION", "/a"]]))).toBeNull();
  });
});

describe("bodyDiff", () => {
  it("shows only the changed lines and two lines around them", () => {
    const want = Array.from({ length: 100 }, (_, i) => `line ${i}`);
    const got = [...want];
    got[50] = "changed";
    const d = bodyDiff(want.join("\n"), got.join("\n"));
    expect(d.filter((l) => l.text !== "…")).toEqual([
      { op: " ", text: "line 48" },
      { op: " ", text: "line 49" },
      { op: "-", text: "line 50" },
      { op: "+", text: "changed" },
      { op: " ", text: "line 51" },
      { op: " ", text: "line 52" },
    ]);
    expect(d[0]).toEqual({ op: " ", text: "…" });
    expect(d.at(-1)).toEqual({ op: " ", text: "…" });
  });

  it("pretty-prints JSON so keys line up, whatever order they came in", () => {
    expect(bodyDiff('{"a":1,"b":2}', '{"b":2,"a":1}')).toEqual([]);
    expect(bodyDiff('{"a":1}', '{"a":2}')).toEqual([{ op: " ", text: "{" }, { op: "-", text: '  "a": 1' }, { op: "+", text: '  "a": 2' }, { op: " ", text: "}" }]);
  });

  it("stops at 40 lines", () => {
    const want = Array.from({ length: 200 }, (_, i) => `a${i}`).join("\n");
    const got = Array.from({ length: 200 }, (_, i) => `b${i}`).join("\n");
    const d = bodyDiff(want, got);
    expect(d.length).toBeLessThanOrEqual(41);
    expect(d.at(-1)).toEqual({ op: " ", text: "…" });
  });

describe("what the shop said, from any API style", () => {
  const res = (body: string): HttpResponse => ({ status: 400, statusText: "Bad Request", headers: [], body });
  it("reads problem details, Connect errors and GraphQL errors", () => {
    expect(problemDetail(res('{"detail": "No product has id 99."}'))).toBe("No product has id 99.");
    expect(problemDetail(res('{"code": "invalid_argument", "message": "customer_id must be set."}'))).toBe("customer_id must be set.");
    expect(problemDetail(res('{"errors": [{"message": "Variable \\"$id\\" is not defined."}]}'))).toBe('Variable "$id" is not defined.');
    expect(problemDetail(res('{"message": "not a Connect error"}'))).toBeUndefined();
  });
});
});
