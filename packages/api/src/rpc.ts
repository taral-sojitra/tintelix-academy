import type { OrderRow, ProductRow, ShopData } from "@tintelix/sql/shop";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { readJson } from "./json";
import { json, reply } from "./reply";
import type { Route } from "./shop";

/**
 * The shop as a Connect RPC service: unary calls over HTTP, POST /<package>.<Service>/<Method> with a JSON body, as
 * connectrpc.com/docs/protocol describes. Messages follow proto3's JSON mapping: lowerCamelCase names (the .proto's own
 * names are accepted too), and fields holding their zero value are left out.
 */

export const RPC_PACKAGE = "tintelix.shop.v1";

/** The .proto the service is built from, as the lesson shows it. */
export const SHOP_PROTO = `syntax = "proto3";

package tintelix.shop.v1;

service ProductService {
  rpc GetProduct(GetProductRequest) returns (Product);
  rpc ListProducts(ListProductsRequest) returns (ListProductsResponse);
}

service OrderService {
  rpc ListOrders(ListOrdersRequest) returns (ListOrdersResponse);
}

message Product {
  int32 id = 1;
  string name = 2;
  string category = 3;
  int32 price = 4;
  int32 stock = 5;
}

message GetProductRequest {
  int32 id = 1;
}

message ListProductsRequest {
  string category = 1;
  int32 page_size = 2;
}

message ListProductsResponse {
  repeated Product products = 1;
}

message Order {
  int32 id = 1;
  int32 customer_id = 2;
  string ordered_at = 3;
  string status = 4;
  int32 total = 5;
}

message ListOrdersRequest {
  int32 customer_id = 1;
}

message ListOrdersResponse {
  repeated Order orders = 1;
}`;

type FieldType = "int32" | "string";
interface Procedure {
  request: string;
  fields: Record<string, FieldType>;
  run: (input: Record<string, number | string>, db: ShopData) => { ok: true; value: object } | { ok: false; code: string; message: string };
}

const camel = (name: string) => name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
/** proto3 JSON leaves a field out when it holds its zero value. */
const present = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== 0 && v !== "" && !(Array.isArray(v) && !v.length)));
const product = (p: ProductRow) => present({ id: p.id, name: p.name, category: p.category, price: p.price, stock: p.stock });
const order = (o: OrderRow) => present({ id: o.id, customerId: o.customer_id, orderedAt: o.ordered_at, status: o.status, total: o.total });
const unset = (field: string) => ({ ok: false as const, code: "invalid_argument", message: `${field} must be set.` });

const PROCEDURES: Record<string, Procedure> = {
  "ProductService/GetProduct": {
    request: "GetProductRequest",
    fields: { id: "int32" },
    run: ({ id }, db) => {
      if (!id) return unset("id");
      const p = db.products.find((x) => x.id === id);
      return p ? { ok: true, value: product(p) } : { ok: false, code: "not_found", message: `No product has id ${id}.` };
    },
  },
  "ProductService/ListProducts": {
    request: "ListProductsRequest",
    fields: { category: "string", page_size: "int32" },
    run: ({ category, page_size }, db) => {
      const rows = db.products.filter((p) => !category || p.category === category);
      return { ok: true, value: present({ products: (page_size ? rows.slice(0, Number(page_size)) : rows).map(product) }) };
    },
  },
  "OrderService/ListOrders": {
    request: "ListOrdersRequest",
    fields: { customer_id: "int32" },
    run: ({ customer_id }, db) => (customer_id ? { ok: true, value: present({ orders: db.orders.filter((o) => o.customer_id === customer_id).map(order) }) } : unset("customer_id")),
  },
};

/** The procedures, as the endpoint list shows them. */
export const RPC_ENDPOINTS: { path: string; does: string; note: string }[] = [
  { path: `/${RPC_PACKAGE}.ProductService/GetProduct`, does: "calls GetProduct: one product", note: 'Send JSON: {"id": 3}.' },
  { path: `/${RPC_PACKAGE}.ProductService/ListProducts`, does: "calls ListProducts: products, by category", note: 'Send JSON: {"category": "Books", "pageSize": 2}. Both fields are optional.' },
  { path: `/${RPC_PACKAGE}.OrderService/ListOrders`, does: "calls ListOrders: a customer's orders", note: 'Send JSON: {"customerId": 3}.' },
];

const connectError = (code: string, message: string): HttpResponse => {
  const status = { invalid_argument: 400, not_found: 404, unimplemented: 501 }[code] ?? 500;
  return json(status, { code, message });
};

/**
 * Reads a request message: each known field the right type, zero values where one is left out. Fields the .proto doesn't
 * have are ignored, as Connect servers do, so a misspelt field reads as unset.
 */
function readMessage(body: string, proc: Procedure): { ok: true; input: Record<string, number | string> } | { ok: false; message: string } {
  const read = readJson(body);
  if (!read.ok) return { ok: false, message: `The body isn't valid JSON: line ${read.line}, column ${read.column}: ${read.message}.` };
  const value = read.value;
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: `${RPC_PACKAGE}.${proc.request} must be a JSON object.` };
  const input: Record<string, number | string> = Object.fromEntries(Object.entries(proc.fields).map(([f, t]) => [f, t === "int32" ? 0 : ""]));
  for (const [key, v] of Object.entries(value)) {
    const field = Object.keys(proc.fields).find((f) => f === key || camel(f) === key);
    if (!field || v === null) continue;
    if (proc.fields[field] === "string") {
      if (typeof v !== "string") return { ok: false, message: `invalid value for string field ${field}: ${JSON.stringify(v)}` };
      input[field] = v;
      continue;
    }
    // proto3 JSON takes an int32 as a number or as a string of digits.
    const n = typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN;
    if (!Number.isInteger(n) || n < -(2 ** 31) || n >= 2 ** 31) return { ok: false, message: `invalid value for int32 field ${field}: ${JSON.stringify(v)}` };
    input[field] = n;
  }
  return { ok: true, input };
}

/**
 * The routes: one per procedure, so a call to the wrong one is named as such, and one for any other name under the
 * package, which answers unimplemented.
 */
export function rpcRoutes(db: ShopData): Route[] {
  const handle = rpcEndpoint(db);
  const escape = (s: string) => s.replace(/[.]/g, "\\.");
  return [
    ...RPC_ENDPOINTS.map((e) => ({ template: e.path, pattern: new RegExp(`^${escape(e.path)}$`), handlers: { POST: (req: HttpRequest) => handle(req, [e.path.slice(RPC_PACKAGE.length + 2)]) } })),
    { template: `/${RPC_PACKAGE}.{Service}/{Method}`, pattern: /^\/tintelix\.shop\.v1\.(\w+\/\w+)$/, handlers: { POST: handle } },
  ];
}

/** POST /tintelix.shop.v1.<Service>/<Method>: one Connect unary call. */
function rpcEndpoint(db: ShopData): (req: HttpRequest, params: string[]) => HttpResponse {
  return (req, [name]) => {
    const proc = PROCEDURES[name!];
    if (!proc) return connectError("unimplemented", `${RPC_PACKAGE}.${name} isn't a procedure on this server: check the method's name in the .proto.`);
    const type = (header(req.headers, "Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (type !== "application/json")
      return reply(415, "text/plain", "This server speaks Connect with the JSON codec: send Content-Type: application/json.", [["Accept-Post", "application/json"]]);
    const version = header(req.headers, "Connect-Protocol-Version");
    if (version !== undefined && version.trim() !== "1") return connectError("invalid_argument", `connect-protocol-version must be "1", not "${version.trim()}".`);
    let message: ReturnType<typeof readMessage>;
    try {
      message = readMessage(req.body, proc);
    } catch {
      // Only a body nested past the stack's depth gets here; answer it rather than leave the call hanging.
      return connectError("invalid_argument", "The body is nested too deeply to read.");
    }
    if (!message.ok) return connectError("invalid_argument", message.message);
    const result = proc.run(message.input, db);
    return result.ok ? json(200, result.value) : connectError(result.code, result.message);
  };
}
