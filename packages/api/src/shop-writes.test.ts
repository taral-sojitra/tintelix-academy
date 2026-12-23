import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { createShop, matchRoute, type Shop } from "./shop";

const send = (shop: Shop, text: string): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return shop.handle(p.requests[0]!);
};
const ask = (text: string) => send(createShop(), text);
const body = (r: HttpResponse) => JSON.parse(r.body) as Record<string, unknown>;
const detail = (r: HttpResponse) => body(r).detail;
const post = (json: string, type = "Content-Type: application/json") => `POST /v1/customers\n${type}\n\n${json}`;
const ASHA = '{"name": "Asha Rao", "email": "asha.rao@example.com"}';

describe("POST /v1/customers", () => {
  it("creates a customer with the next id and says where it lives", () => {
    const shop = createShop();
    const r = send(shop, post(ASHA));
    expect([r.status, r.statusText, header(r.headers, "Location"), header(r.headers, "Content-Type")]).toEqual([201, "Created", "/v1/customers/21", "application/json"]);
    expect(body(r)).toEqual({ id: 21, name: "Asha Rao", email: "asha.rao@example.com", city: null, country: "India", signed_up: "2026-11-01" });
    expect(Object.keys(body(r))).toEqual(["id", "name", "email", "city", "country", "signed_up"]);
    expect(send(shop, "GET /v1/customers/21").body).toBe(r.body);
    expect(body(send(shop, post('{"name": "Ben Roy", "email": "ben.roy@example.com", "city": "Leeds", "country": "UK"}')))).toMatchObject({ id: 22, city: "Leeds", country: "UK" });
  });

  it("keeps every shop apart", () => {
    send(createShop(), post(ASHA));
    expect(ask("GET /v1/customers/21").status).toBe(404);
  });

  it("wants JSON, and says so", () => {
    expect([ask(post(ASHA, "X-Note: none")).status, detail(ask(post(ASHA, "X-Note: none")))]).toEqual([415, "The body needs a Content-Type: application/json header, so the shop knows how to read it."]);
    expect(detail(ask(post(ASHA, "Content-Type: text/plain; charset=utf-8")))).toBe("The shop reads JSON bodies, and this one says it's text/plain. Send Content-Type: application/json.");
    expect(ask(post(ASHA, "Content-Type: application/json; charset=utf-8")).status).toBe(201);
    expect(ask(post(ASHA, "Content-Type: APPLICATION/JSON")).status).toBe(201);
  });

  it("says what's wrong with the body", () => {
    expect([ask(post("")).status, detail(ask(post("")))]).toEqual([400, "The request has no body: send it as JSON."]);
    expect(detail(ask(post('{"name": "Asha Rao, "email": "a@b.c"}')))).toBe("The body isn't valid JSON: line 1, column 22: expected a comma or } but found e.");
    for (const v of ["[]", '"x"', "12"]) {
      const r = ask(post(v));
      expect([r.status, detail(r)], v).toEqual([422, 'The body must be a JSON object, like {"name": "Asha Rao"}.']);
    }
  });

  it("lists every problem with the customer", () => {
    const one = ask(post('{"name": "Asha Rao"}'));
    expect([one.status, one.statusText]).toEqual([422, "Unprocessable Content"]);
    expect(body(one)).toEqual({ type: "about:blank", title: "Unprocessable Content", status: 422, detail: "The customer has 1 problem: email is required.", errors: [{ field: "email", message: "is required" }] });
    const two = ask(post('{"name": 5, "email": "asha"}'));
    expect(detail(two)).toBe("The customer has 2 problems: name must be text; email must be an email address, like asha@example.com.");
    expect(body(ask(post('{"name": " ", "email": "a@b.c", "city": 3, "country": ""}'))).errors).toEqual([
      { field: "name", message: "can't be empty" },
      { field: "city", message: "must be text or null" },
      { field: "country", message: "can't be empty" },
    ]);
  });

  it("won't give two customers one email, whatever the case", () => {
    const r = ask(post('{"name": "K", "email": "KABIR.MEHTA@EXAMPLE.COM"}'));
    expect([r.status, r.statusText, detail(r)]).toEqual([409, "Conflict", "Customer 3 already has that email."]);
  });
});

describe("PUT, PATCH and DELETE /v1/customers/{id}", () => {
  const put = (id: number, json: string) => `PUT /v1/customers/${id}\nContent-Type: application/json\n\n${json}`;
  const patch = (id: number, json: string, type = "application/merge-patch+json") => `PATCH /v1/customers/${id}\nContent-Type: ${type}\n\n${json}`;

  it("PUT replaces the whole customer, keeping id and sign-up date", () => {
    const r = ask(put(7, '{"name": "Arjun Desai", "email": "arjun.desai@example.com", "city": "Mumbai"}'));
    expect([r.status, body(r)]).toEqual([200, { id: 7, name: "Arjun Desai", email: "arjun.desai@example.com", city: "Mumbai", country: "India", signed_up: "2025-05-02" }]);
    expect(body(ask(put(7, '{"name": "Arjun Desai", "email": "arjun.desai@example.com"}'))).city).toBeNull();
  });

  it("PUT checks the id, the fields and the email", () => {
    expect(detail(ask(put(99, ASHA)))).toBe("No customer has id 99.");
    expect(ask(put(7, '{"name": "Arjun Desai"}')).status).toBe(422);
    expect(detail(ask(put(7, '{"name": "A", "email": "kabir.mehta@example.com"}')))).toBe("Customer 3 already has that email.");
  });

  it("PATCH changes only what it's sent, as a merge patch", () => {
    const shop = createShop();
    const r = send(shop, patch(7, '{"city": "Mumbai"}'));
    expect([r.status, body(r)]).toEqual([200, { id: 7, name: "Arjun Desai", email: "arjun.desai@example.com", city: "Mumbai", country: "India", signed_up: "2025-05-02" }]);
    expect(body(send(shop, "GET /v1/customers/7")).city).toBe("Mumbai");
    expect(body(ask(patch(7, '{"city": null}'))).city).toBeNull();
    expect(ask(patch(7, '{"city": "Goa"}', "application/json")).status).toBe(200);
  });

  it("PATCH can't remove a required field or break one", () => {
    expect(body(ask(patch(7, '{"name": null, "email": "x"}'))).errors).toEqual([
      { field: "name", message: "can't be removed" },
      { field: "email", message: "must be an email address, like asha@example.com" },
    ]);
    expect(ask(patch(7, '{"email": "ARJUN.DESAI@example.com"}')).status).toBe(200);
  });

  it("DELETE removes a customer with no orders, and keeps one with orders", () => {
    const shop = createShop();
    const r = send(shop, "DELETE /v1/customers/12");
    expect(r).toEqual({ status: 204, statusText: "No Content", headers: [], body: "" });
    expect(send(shop, "GET /v1/customers/12").status).toBe(404);
    const kept = ask("DELETE /v1/customers/3");
    expect([kept.status, detail(kept)]).toEqual([409, "Customer 3 has 7 orders, so the shop keeps them."]);
    expect(detail(ask("DELETE /v1/customers/99"))).toBe("No customer has id 99.");
  });

  it("allows the methods it takes", () => {
    expect(matchRoute("/v1/customers/7")).toEqual({ template: "/v1/customers/{id}", methods: ["GET", "HEAD", "PUT", "PATCH", "DELETE"] });
    expect(header(ask("POST /v1/customers/7").headers, "Allow")).toBe("GET, HEAD, PUT, PATCH, DELETE");
  });
});

describe("QUERY /v1/products", () => {
  const query = (json: string) => `QUERY /v1/products\nContent-Type: application/json\n\n${json}`;
  const names = (r: HttpResponse) => (body(r).data as { name: string }[]).map((p) => p.name);

  it("filters by what the body asks for", () => {
    expect(names(ask(query('{"category": "Electronics", "max_price": 2500}')))).toEqual(["Wireless Earbuds", "Power Bank", "USB-C Cable"]);
    expect(names(ask(query('{"category": "Home", "in_stock": true}')))).toEqual(["Steel Water Bottle", "Cotton Bedsheet", "Table Lamp"]);
    expect(names(ask(query('{"min_price": 3000}')))).toEqual(["Smart Watch", "Bluetooth Speaker"]);
    expect(names(ask(query("{}")))).toHaveLength(15);
  });

  it("says which filters it has, and what each takes", () => {
    expect(detail(ask(query('{"colour": "red"}')))).toBe("The shop can't filter by colour. It filters by category, min_price, max_price and in_stock.");
    expect(detail(ask(query('{"max_price": "600"}')))).toBe('max_price must be a number, like 600, not text like "600".');
    expect(detail(ask(query('{"min_price": true}')))).toBe("min_price must be a number, like 600.");
    expect(detail(ask(query('{"in_stock": "true"}')))).toBe("in_stock must be true or false, without quotes.");
    expect(detail(ask(query('{"category": 5}')))).toBe('category must be text, like "Books".');
    expect(detail(ask(query("[]")))).toBe('The body must be a JSON object, like {"category": "Books"}.');
    expect(ask("QUERY /v1/products\n\n{}").status).toBe(415);
  });

  it("says it takes QUERY", () => {
    expect(header(ask("GET /v1/products").headers, "Accept-Query")).toBe("application/json");
    expect(header(ask(query("{}")).headers, "Accept-Query")).toBe("application/json");
    expect(matchRoute("/v1/products")!.methods).toEqual(["GET", "HEAD", "QUERY"]);
  });
});

describe("Accept", () => {
  it("answers 406 only when the request can't read JSON", () => {
    for (const a of ["*/*", "application/*", "application/json", "text/html, application/json;q=0.9"]) expect(ask(`GET /v1/products/3\nAccept: ${a}`).status, a).toBe(200);
    const r = ask("GET /v1/products/3\nAccept: text/html");
    expect([r.status, r.statusText, detail(r)]).toEqual([406, "Not Acceptable", "The shop answers in JSON only. Send Accept: application/json, or leave Accept off."]);
  });
});
