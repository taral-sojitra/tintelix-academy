import { describe, expect, it } from "vitest";
import { header, type HttpResponse } from "./http";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { encodeMessage, grpcFrame, hex } from "./protobuf";
import { endpoints } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";

const R: ShopOptions = { rpc: true };
const send = (text: string): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return createShop(R).handle(p.requests[0]!);
};
const call = (method: string, body: string, extra = "\nConnect-Protocol-Version: 1") => send(`POST /tintelix.shop.v1.${method}\nContent-Type: application/json${extra}\n\n${body}`);
const body = (r: HttpResponse) => JSON.parse(r.body);
const connectError = (r: HttpResponse) => [r.status, body(r).code, body(r).message];

describe("protobuf bytes", () => {
  it("matches the encoding guide's examples", () => {
    expect(hex(encodeMessage([{ num: 1, type: "varint", value: 150 }]))).toBe("08 96 01");
    expect(hex(encodeMessage([{ num: 2, type: "string", value: "testing" }]))).toBe("12 07 74 65 73 74 69 6e 67");
    expect(hex(grpcFrame(encodeMessage([{ num: 1, type: "varint", value: 3 }])))).toBe("00 00 00 00 02 08 03");
    expect(hex(encodeMessage([{ num: 1, type: "varint", value: 0 }]))).toBe("");
  });
});

describe("Connect calls", () => {
  it("calls a procedure with JSON", () => {
    const r = call("ProductService/GetProduct", '{"id": 3}');
    expect([r.status, header(r.headers, "Content-Type")]).toEqual([200, "application/json"]);
    expect(body(r)).toEqual({ id: 3, name: "Power Bank", category: "Electronics", price: 1299, stock: 200 });
  });

  it("leaves zero values out, as proto3 JSON does", () => {
    expect(body(call("ProductService/GetProduct", '{"id": 9}'))).toEqual({ id: 9, name: "Spice Box", category: "Home", price: 899 });
    expect(body(call("ProductService/ListProducts", '{"category": "Toys"}'))).toEqual({});
  });

  it("takes lowerCamelCase or the .proto's names, and numbers as strings", () => {
    const orders = body(call("OrderService/ListOrders", '{"customerId": 3}')).orders;
    expect(orders.map((o: { id: number }) => o.id)).toEqual([2, 5, 15, 19, 20, 35, 51]);
    expect(orders[0]).toEqual({ id: 2, customerId: 3, orderedAt: "2026-01-14", status: "delivered", total: 7697 });
    expect(body(call("OrderService/ListOrders", '{"customer_id": 3}')).orders).toHaveLength(7);
    expect(body(call("OrderService/ListOrders", '{"customerId": "3"}')).orders).toHaveLength(7);
    expect(body(call("ProductService/ListProducts", '{"category": "Books", "pageSize": 2}')).products.map((p: { name: string }) => p.name)).toEqual(["The Pragmatic Coder", "Data at Scale"]);
    expect(body(call("ProductService/GetProduct", '{"id": 3}', ""))).toMatchObject({ id: 3 });
  });

  it("answers mistakes with Connect errors", () => {
    expect(connectError(call("ProductService/GetProduct", '{"id": 99}'))).toEqual([404, "not_found", "No product has id 99."]);
    // Connect servers ignore fields their .proto doesn't have, so a misspelt field reads as unset.
    expect(connectError(call("OrderService/ListOrders", '{"customer": 3}'))).toEqual([400, "invalid_argument", "customer_id must be set."]);
    expect(body(call("ProductService/GetProduct", '{"id": 3, "colour": "red"}'))).toMatchObject({ id: 3, name: "Power Bank" });
    expect(connectError(call("OrderService/ListOrders", '{"customerId": "three"}'))).toEqual([400, "invalid_argument", 'invalid value for int32 field customer_id: "three"']);
    expect(connectError(call("OrderService/ListOrders", "{}"))).toEqual([400, "invalid_argument", "customer_id must be set."]);
    expect(connectError(call("ProductService/GetProduct", ""))[1]).toBe("invalid_argument");
    expect(connectError(call("ProductService/GetProduct", '{"id": 3}', "\nConnect-Protocol-Version: 2"))).toEqual([400, "invalid_argument", 'connect-protocol-version must be "1", not "2".']);
    expect(connectError(call("ProductService/GetProducts", '{"id": 3}'))).toEqual([501, "unimplemented", "tintelix.shop.v1.ProductService/GetProducts isn't a procedure on this server: check the method's name in the .proto."]);
    expect(header(call("ProductService/GetProduct", '{"id": 3}').headers, "Content-Type")).toBe("application/json");
    expect(connectError(call("ProductService/GetProduct", '{"id": 99}')).length).toBe(3);
    expect(header(call("ProductService/GetProduct", '{"id": 99}').headers, "Content-Type")).toBe("application/json");
  });

  it("speaks the JSON codec, over POST", () => {
    expect(send("POST /tintelix.shop.v1.ProductService/GetProduct\nContent-Type: application/proto\n\nx").status).toBe(415);
    expect(send("GET /tintelix.shop.v1.ProductService/GetProduct").status).toBe(405);
  });

  it("gives each procedure its own route, so a call to the wrong one is named", () => {
    expect(matchRoute("/tintelix.shop.v1.ProductService/ListProducts", R)?.template).toBe("/tintelix.shop.v1.ProductService/ListProducts");
    expect(matchRoute("/tintelix.shop.v1.OrderService/ListOrders", R)?.template).toBe("/tintelix.shop.v1.OrderService/ListOrders");
    expect(matchRoute("/tintelix.shop.v1.OrderService/GetOrder", R)?.template).toBe("/tintelix.shop.v1.{Service}/{Method}");
  });

  it("lists and documents the procedures only in their shop", () => {
    expect(createShop({}).handle((parseRequests('POST /tintelix.shop.v1.ProductService/GetProduct\nContent-Type: application/json\n\n{"id": 3}') as { ok: true; requests: never[] }).requests[0]!).status).toBe(404);
    expect(endpoints(R).filter((e) => e.path.startsWith("/tintelix")).map((e) => e.path)).toEqual([
      "/tintelix.shop.v1.ProductService/GetProduct",
      "/tintelix.shop.v1.ProductService/ListProducts",
      "/tintelix.shop.v1.OrderService/ListOrders",
    ]);
    for (const e of endpoints(R)) expect(matchRoute(e.path.replace("{id}", "1"), R)?.methods, e.path).toContain(e.method);
    expect(Object.keys((openApiDocument(R) as { paths: Record<string, unknown> }).paths)).toContain("/tintelix.shop.v1.OrderService/ListOrders");
  });
});
