import { describe, expect, it } from "vitest";
import { header } from "./http";
import { openApiDocument } from "./openapi";
import { LIST_PARAMS } from "./params";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";

type Op = { summary: string; description?: string; parameters?: { name: string; in: string; required?: boolean; schema: Record<string, unknown> }[]; deprecated?: boolean; requestBody?: unknown; responses: Record<string, unknown>; security?: unknown };
type Doc = { openapi: string; info: unknown; servers: unknown; paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, { required?: string[] }>; securitySchemes: Record<string, unknown> } };
const doc = (options?: ShopOptions) => openApiDocument(options) as Doc;
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace", "query"];
const operations = (d: Doc) => Object.entries(d.paths).flatMap(([path, item]) => Object.keys(item).filter((k) => METHODS.includes(k)).map((m) => `${m.toUpperCase()} ${path}`));

describe("the OpenAPI document", () => {
  it("says what it is and where the API lives", () => {
    expect(doc()).toMatchObject({ openapi: "3.2.1", info: { title: "Tintelix Shop API", version: "1.0.0" }, servers: [{ url: "/sandbox/api" }] });
  });

  it.each([[{}], [{ versioning: true }], [{ apiKeys: true }], [{ oauth: true }], [{ idempotency: true }], [{ graphql: true }], [{ rpc: true }], [{ webhooks: true }]])("has one operation per endpoint line and no others (%o)", (options) => {
    const lines = endpoints(options).map((e) => `${e.method} ${e.path}`);
    expect(operations(doc(options)).sort()).toEqual([...lines].sort());
    for (const e of endpoints(options)) {
      const op = doc(options).paths[e.path]![e.method.toLowerCase()]!;
      expect(op.summary).toBe(e.does[0]!.toUpperCase() + e.does.slice(1));
      expect(op.description).toBe(e.note);
      expect(matchRoute(e.path.replace("{id}", "1"), options)?.methods).toContain(e.method);
    }
  });

  it("puts QUERY under the path item's query field", () => {
    expect(doc().paths["/v1/products"]!.query).toMatchObject({ summary: "Searches the products with a JSON body", requestBody: { content: { "application/json": { schema: { $ref: "#/components/schemas/ProductFilter" } } } } });
  });

  it("takes each list's query parameters from LIST_PARAMS", () => {
    for (const [template, params] of Object.entries(LIST_PARAMS)) {
      const op = doc({ versioning: true, oauth: true }).paths[template]!.get!;
      expect(op.parameters!.filter((p) => p.in === "query").map((p) => p.name), template).toEqual(params.map((p) => p.name));
    }
    const sort = doc().paths["/v1/products"]!.get!.parameters!.find((p) => p.name === "sort")!;
    expect(sort.schema.enum).toEqual(LIST_PARAMS["/v1/products"]!.find((p) => p.name === "sort")!.enum);
    expect(doc().paths["/v1/products"]!.get!.parameters!.find((p) => p.name === "limit")!.schema).toEqual({ type: "integer", minimum: 1, maximum: 100 });
  });

  it("names the id in every path that has one", () => {
    for (const [path, item] of Object.entries(doc().paths)) {
      for (const op of Object.values(item)) {
        const ids = (op.parameters ?? []).filter((p) => p.in === "path");
        expect(ids, path).toEqual(path.includes("{id}") ? [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }] : []);
      }
    }
  });

  it("describes bodies, replies and problems", () => {
    const d = doc();
    expect(d.components.schemas.NewCustomer!.required).toEqual(["name", "email"]);
    expect(d.paths["/v1/customers"]!.post!.responses["201"]).toMatchObject({ content: { "application/json": { schema: { $ref: "#/components/schemas/Customer" } } } });
    expect(d.paths["/v1/customers/{id}"]!.delete!.responses["204"]).toBeDefined();
    expect(d.paths["/v1/customers/{id}"]!.patch!.requestBody).toMatchObject({ content: { "application/merge-patch+json": { schema: { $ref: "#/components/schemas/CustomerPatch" } } } });
    for (const item of Object.values(d.paths)) for (const op of Object.values(item)) expect(op.responses.default).toEqual({ description: "A problem, as RFC 9457 problem details.", content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } });
    expect(d.paths["/v1/reports/sales"]!.get!.security).toEqual([{ bearer: [] }]);
    expect(d.components.securitySchemes.bearer).toEqual({ type: "http", scheme: "bearer" });
    const refs = JSON.stringify(doc({ versioning: true })).match(/#\/components\/schemas\/\w+/g)!;
    for (const r of new Set(refs)) expect(doc({ versioning: true }).components.schemas, r).toHaveProperty(r.split("/").at(-1)!);
  });

  it("marks v1 products deprecated in a shop with versioning, with v2's prices in paise", () => {
    expect(doc().paths["/v1/products"]!.get!.deprecated).toBeUndefined();
    const d = doc({ versioning: true });
    expect(d.paths["/v1/products"]!.get!.deprecated).toBe(true);
    expect(d.paths["/v1/products/{id}"]!.get!.deprecated).toBe(true);
    expect(d.paths["/v1/products"]!.query!.deprecated).toBeUndefined();
    expect(d.paths["/v2/products/{id}"]!.get!.responses["200"]).toMatchObject({ content: { "application/json": { schema: { $ref: "#/components/schemas/ProductV2" } } } });
    expect(d.paths["/v2/products"]!.get!.parameters!.find((p) => p.name === "max_price")).toMatchObject({ description: "Only products costing at most this many paise." });
  });

  it("is served at GET /v1/openapi.json, with an ETag", () => {
    for (const options of [{}, { versioning: true }]) {
      const p = parseRequests("GET /v1/openapi.json");
      if (!p.ok) throw new Error(p.message);
      const r = createShop(options).handle(p.requests[0]!);
      expect(r.status).toBe(200);
      expect(header(r.headers, "Content-Type")).toBe("application/json");
      expect(header(r.headers, "ETag")).toMatch(/^"[0-9a-f]{8}"$/);
      expect(JSON.parse(r.body)).toEqual(openApiDocument(options));
    }
  });
});
