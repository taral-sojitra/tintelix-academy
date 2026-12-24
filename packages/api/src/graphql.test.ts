import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";

const G: ShopOptions = { graphql: true };
const post = (body: string, extra = "") => {
  const p = parseRequests(`POST /graphql\nContent-Type: application/json${extra}\n\n${body}`);
  if (!p.ok) throw new Error(p.message);
  return createShop(G).handle(p.requests[0]!);
};
const gql = (query: string, variables?: object, extra = "") => post(JSON.stringify(variables ? { query, variables } : { query }), extra);
const body = (r: HttpResponse) => JSON.parse(r.body);
const err = (r: HttpResponse) => [r.status, body(r).errors[0].message, "data" in body(r)];

describe("GraphQL", () => {
  it("answers exactly the fields asked for", () => {
    const r = gql("{ product(id: 3) { name price } }");
    expect(r.status).toBe(200);
    expect(header(r.headers, "Content-Type")).toBe("application/graphql-response+json");
    expect(body(r)).toEqual({ data: { product: { name: "Power Bank", price: 1299 } }, extensions: { sqlQueries: 1 } });
  });

  it("follows nested fields in one request", () => {
    const r = gql("query Kabir { customer(id: 3) { name orders(first: 2) { id total items { quantity product { name } } } } }");
    expect(body(r).data).toEqual({
      customer: {
        name: "Kabir Mehta",
        orders: [
          { id: 2, total: 7697, items: [{ quantity: 1, product: { name: "Smart Watch" } }, { quantity: 1, product: { name: "Yoga Mat" } }, { quantity: 1, product: { name: "Skipping Rope" } }] },
          { id: 5, total: expect.any(Number), items: expect.any(Array) },
        ],
      },
    });
  });

  it("counts the queries naive resolvers run: N+1", () => {
    expect(body(gql("{ customers { name orders { total } } }")).extensions).toEqual({ sqlQueries: 21 });
    expect(body(gql("{ customers(first: 3) { name } }")).extensions).toEqual({ sqlQueries: 1 });
  });

  it("takes aliases, __typename, comments, commas, filters and nulls", () => {
    const r = gql("# two products\n{ a: product(id: 1) { __typename name }, b: product(id: 99) { name } books: products(category: \"Books\") { name } }");
    expect(body(r).data).toEqual({ a: { __typename: "Product", name: "Wireless Earbuds" }, b: null, books: [{ name: "The Pragmatic Coder" }, { name: "Data at Scale" }, { name: "Notebook Pack" }] });
    expect(body(gql('{ customers(city: "Mumbai") { name signedUp } }')).data.customers).toEqual([{ name: "Kabir Mehta", signedUp: "2025-02-21" }, { name: "Riya Sen", signedUp: expect.any(String) }]);
    expect(body(gql("{ order(id: 7) { orderedAt status coupon customer { id } } }")).data.order).toEqual({ orderedAt: "2026-02-08", status: "delivered", coupon: null, customer: { id: 4 } });
  });

  it("takes variables, with defaults", () => {
    expect(body(gql("query P($id: Int!) { product(id: $id) { name } }", { id: 5 })).data).toEqual({ product: { name: "USB-C Cable" } });
    expect(body(gql("query P($id: Int = 6) { product(id: $id) { name } }")).data).toEqual({ product: { name: "Steel Water Bottle" } });
    expect(body(post(JSON.stringify({ query: "query A { product(id: 1) { id } } query B { product(id: 2) { id } }", operationName: "B" }))).data).toEqual({ product: { id: 2 } });
  });

  it.each([
    ["a typo", "{ product(id: 3) { nmae } }", 'Cannot query field "nmae" on type "Product". Did you mean "name"?', { line: 1, column: 20 }],
    ["no subfields", "{ customer(id: 3) }", 'Field "customer" of type "Customer" must have a selection of subfields. Did you mean "customer { ... }"?', { line: 1, column: 3 }],
    ["subfields on a scalar", "{ product(id: 3) { name { first } } }", 'Field "name" must not have a selection since type "String!" has no subfields.', { line: 1, column: 20 }],
    ["a missing argument", "{ product { name } }", 'Field "product" argument "id" of type "Int!" is required, but it was not provided.', { line: 1, column: 3 }],
    ["an unknown argument", "{ product(ids: 3) { name } }", 'Unknown argument "ids" on field "Query.product". Did you mean "id"?', { line: 1, column: 11 }],
    ["a string for an Int", '{ product(id: "3") { name } }', 'Int cannot represent non-integer value: "3"', { line: 1, column: 15 }],
    ["a syntax error", "{ product(id: 3) { name }", "Syntax Error: Expected Name, found <EOF>.", { line: 1, column: 26 }],
    ["an undefined variable", "{ product(id: $id) { name } }", 'Variable "$id" is not defined.', { line: 1, column: 15 }],
  ])("refuses %s with 400 and where", (_, query, message, location) => {
    const r = gql(query);
    expect(err(r)).toEqual([400, message, false]);
    expect(body(r).errors[0].locations).toEqual([location]);
  });

  it("refuses requests it can't run", () => {
    expect(err(gql("query P($id: Int!) { product(id: $id) { name } }"))).toEqual([400, 'Variable "$id" of required type "Int!" was not provided.', false]);
    expect(err(gql("query A { product(id: 1) { id } } query B { product(id: 2) { id } }"))).toEqual([400, "Must provide operation name if query contains multiple operations.", false]);
    expect(err(gql("mutation { addProduct { id } }"))[1]).toBe("This sandbox's GraphQL schema has queries only: no mutation type.");
    expect(err(gql("{ product(id: 1) { ...Bits } } fragment Bits on Product { name }"))[1]).toBe("This sandbox's GraphQL server doesn't support fragments: list the fields instead.");
    expect(err(post('{"variables": {}}'))).toEqual([400, "Send the GraphQL document in the request's query field.", false]);
    expect(err(post("{query"))[0]).toBe(400);
  });

  it("takes the GraphQL response media type in Accept", () => {
    expect(gql("{ product(id: 3) { id } }", undefined, "\nAccept: application/graphql-response+json, application/json;q=0.9").status).toBe(200);
  });

  it("lists and documents POST /graphql only in its shop", () => {
    const plain = parseRequests('POST /graphql\nContent-Type: application/json\n\n{"query": "{ product(id: 1) { id } }"}');
    if (!plain.ok) throw new Error(plain.message);
    expect(createShop({}).handle(plain.requests[0]!).status).toBe(404);
    expect(endpoints(G).filter((e) => e.path === "/graphql").map((e) => e.method)).toEqual(["POST"]);
    expect(matchRoute("/graphql", G)?.methods).toEqual(["POST"]);
    const doc = openApiDocument(G) as { paths: Record<string, Record<string, unknown>> };
    expect(Object.keys(doc.paths["/graphql"]!)).toEqual(["post"]);
  });

describe("review fixes", () => {
  const G2 = { graphql: true };
  const run = (query: string) => {
    const p = parseRequests(`POST /graphql\nContent-Type: application/json\n\n${JSON.stringify({ query })}`);
    if (!p.ok) throw new Error(p.message);
    return createShop(G2).handle(p.requests[0]!);
  };
  const first = (query: string) => {
    const r = run(query);
    return [r.status, JSON.parse(r.body).errors?.[0]?.message];
  };

  it("treats names every JS object has as the unknown fields they are", () => {
    expect(first("{ constructor }")).toEqual([400, 'Cannot query field "constructor" on type "Query".']);
    expect(first("{ __proto__ }")[0]).toBe(400);
    expect(first("{ product(id: 3) { toString } }")).toEqual([400, 'Cannot query field "toString" on type "Product".']);
    expect(first("{ product(id: 3) { hasOwnProperty { x } } }")[0]).toBe(400);
    expect(first("{ product(id: 3, constructor: 1) { name } }")).toEqual([400, 'Unknown argument "constructor" on field "Query.product".']);
  });

  it("answers a query nested too deeply to read with 400, not a crash", () => {
    expect(first(`{ product(id: ${"[".repeat(20000)}) { name } }`)).toEqual([400, "The query is nested too deeply to read."]);
  });

  it("refuses a query more than 5 levels deep before running it", () => {
    const deep = "{ customers { orders { customer { orders { customer { orders { id } } } } } } }";
    expect(first(deep)).toEqual([400, "Query is too deep: 6 levels of nested fields, and this server allows 5."]);
    expect(JSON.parse(run(deep).body).errors[0].locations).toEqual([{ line: 1, column: 64 }]);
    expect(run("{ customer(id: 3) { name orders(first: 1) { id total items { quantity product { name } } } } }").status).toBe(200);
  });

  it("stops a query that needs more than 1000 database queries", () => {
    const five = "customers { orders { customer { orders { customer { name } } } } }";
    expect(run(`{ ${five} }`).status).toBe(200);
    // One copy makes 399 queries, so three make 1197.
    expect(run(`{ a: ${five} b: ${five} }`).status).toBe(200);
    expect(first(`{ a: ${five} b: ${five} c: ${five} }`)).toEqual([400, "Query is too costly: it needs more than 1000 database queries, and this server stops there."]);
  });
});
});
