import { shopData, type ShopData } from "@tintelix/sql/shop";
import { customerFields, customerProblems, emailOwner, jsonBody } from "./customers";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { json, problem } from "./reply";

export { problem, STATUS_TEXT } from "./reply";

export interface Shop {
  handle(req: HttpRequest): HttpResponse;
}

/** The shop's fixed today: what a new customer's signed_up says. */
const TODAY = "2026-11-01";
const PAGE = 20;
const MAX_PAGE = 100;


const cursorFor = (id: number) => btoa(String(id)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function afterCursor(cursor: string): number | null {
  try {
    const text = atob(cursor.replace(/-/g, "+").replace(/_/g, "/"));
    return /^\d+$/.test(text) ? Number(text) : null;
  } catch {
    return null;
  }
}

/** One page of a list, sorted by id, with `next` when more remain; the request's other query values ride along in next. */
function page<T extends { id: number }>(req: HttpRequest, items: T[]): HttpResponse {
  const q = new Map(req.query);
  let limit = PAGE;
  if (q.has("limit")) {
    const l = q.get("limit")!;
    if (!/^\d+$/.test(l) || Number(l) < 1 || Number(l) > MAX_PAGE) return problem(400, `limit must be a whole number from 1 to ${MAX_PAGE}.`);
    limit = Number(l);
  }
  let after = 0;
  if (q.has("cursor")) {
    const a = afterCursor(q.get("cursor")!);
    if (a === null) return problem(400, "That cursor isn't one the shop gave out.");
    after = a;
  }
  const rest = items.filter((x) => x.id > after).sort((a, b) => a.id - b.id);
  const data = rest.slice(0, limit);
  let next: string | null = null;
  if (rest.length > limit) {
    const params = new URLSearchParams(req.query.filter(([k]) => k !== "cursor"));
    params.set("cursor", cursorFor(data.at(-1)!.id));
    next = `${req.path}?${params}`;
  }
  return json(200, { data, next });
}

type Handler = (req: HttpRequest, params: string[]) => HttpResponse;
interface Route {
  template: string;
  pattern: RegExp;
  handlers: Record<string, Handler>;
}

/** A path as a person wrote it: %7Bid%7D reads {id} again. */
export const decodedSegment = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const byId = <T extends { id: number }>(rows: T[], raw: string) => (/^\d+$/.test(raw) ? rows.find((r) => r.id === Number(raw)) : undefined);
const FILTERS = ["category", "min_price", "max_price", "in_stock"];
const withHeader = (res: HttpResponse, name: string, value: string): HttpResponse => ({ ...res, headers: [...res.headers, [name, value]] });

/** QUERY /v1/products: the body's filters, checked one by one, then the products that pass them all. */
function search(req: HttpRequest, products: ShopData["products"]): HttpResponse {
  const got = jsonBody(req, '{"category": "Books"}');
  if (!got.ok) return got.res;
  const f = got.value;
  const unknown = Object.keys(f).find((k) => !FILTERS.includes(k));
  if (unknown !== undefined) return problem(422, `The shop can't filter by ${unknown}. It filters by category, min_price, max_price and in_stock.`);
  if (f.category !== undefined && typeof f.category !== "string") return problem(422, 'category must be text, like "Books".');
  for (const k of ["min_price", "max_price"] as const) {
    const v = f[k];
    if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v)))
      return problem(422, typeof v === "string" ? `${k} must be a number, like 600, not text like ${JSON.stringify(v)}.` : `${k} must be a number, like 600.`);
  }
  if (f.in_stock !== undefined && typeof f.in_stock !== "boolean") return problem(422, "in_stock must be true or false, without quotes.");
  const hits = products.filter(
    (p) =>
      (f.category === undefined || p.category === f.category) &&
      (f.min_price === undefined || p.price >= (f.min_price as number)) &&
      (f.max_price === undefined || p.price <= (f.max_price as number)) &&
      (f.in_stock === undefined || p.stock > 0 === f.in_stock),
  );
  return page(req, hits);
}

/** A reply's ETag: FNV-1a (32 bits) of the body's UTF-8 bytes, in quotes. Same body, same tag, in every shop. */
function etagOf(body: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(body)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `"${h.toString(16).padStart(8, "0")}"`;
}

/** Whether If-None-Match names this tag: exactly, as W/"…", in a comma list, or *. */
function matches(ifNoneMatch: string, etag: string): boolean {
  return ifNoneMatch.split(",").some((t) => {
    const v = t.trim();
    return v === "*" || v.replace(/^W\//, "") === etag;
  });
}

const TOKENS: Record<string, { staff: boolean; name: string }> = { "staff-token": { staff: true, name: "Neha Kapoor" }, "kabir-token": { staff: false, name: "Kabir Mehta" } };
const signIn = (detail: string) => problem(401, detail, [["WWW-Authenticate", 'Bearer realm="shop"']]);

/** GET /v1/reports/sales: staff only, by bearer token; each month's orders and revenue, cancelled orders left out. */
function salesReport(req: HttpRequest, orders: ShopData["orders"]): HttpResponse {
  const auth = header(req.headers, "Authorization");
  if (auth === undefined) return signIn("Sign in first: send Authorization: Bearer and your token.");
  const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  if (!m) return signIn("Send the token as Authorization: Bearer <token>.");
  const who = TOKENS[m[1]!];
  if (!who) return signIn("That token isn't one the shop gave out.");
  if (!who.staff) return problem(403, `This report is for staff, and ${who.name} is signed in as a customer.`);
  const months = new Map<string, { month: string; orders: number; revenue: number }>();
  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const month = o.ordered_at.slice(0, 7);
    const row = months.get(month) ?? { month, orders: 0, revenue: 0 };
    row.orders++;
    row.revenue += o.total;
    months.set(month, row);
  }
  return json(200, { data: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)), next: null });
}

/** Whether the request's Accept header (if any) takes JSON. */
function takesJson(req: HttpRequest): boolean {
  const accept = header(req.headers, "Accept");
  if (accept === undefined) return true;
  return accept.split(",").some((range) => ["*/*", "application/*", "application/json"].includes(range.split(";")[0]!.trim().toLowerCase()));
}

function routes(db: ShopData): Route[] {
  let nextCustomer = Math.max(0, ...db.customers.map((c) => c.id)) + 1;
  const customer = (raw: string) => byId(db.customers, raw);
  const noCustomer = (raw: string) => problem(404, `No customer has id ${decodedSegment(raw)}.`);
  const clash = (email: string, self?: number) => {
    const owner = emailOwner(db.customers, email, self);
    return owner ? problem(409, `Customer ${owner.id} already has that email.`) : null;
  };
  const CUSTOMER_EXAMPLE = '{"name": "Asha Rao"}';
  const one = <T extends { id: number }>(rows: T[], noun: string, raw: string, show: (row: T) => unknown = (r) => r) => {
    const row = byId(rows, raw);
    return row ? json(200, show(row)) : problem(404, `No ${noun} has id ${decodedSegment(raw)}.`);
  };
  const where = <T,>(rows: T[], req: HttpRequest, field: keyof T & string) => {
    const want = new Map(req.query).get(field);
    return want === undefined ? rows : rows.filter((r) => r[field] === want);
  };
  return [
    {
      template: "/v1/products",
      pattern: /^\/v1\/products$/,
      handlers: {
        GET: (req) => withHeader(page(req, where(db.products, req, "category")), "Accept-Query", "application/json"),
        QUERY: (req) => withHeader(search(req, db.products), "Accept-Query", "application/json"),
      },
    },
    { template: "/v1/products/{id}", pattern: /^\/v1\/products\/([^/]+)$/, handlers: { GET: (_, [id]) => one(db.products, "product", id!) } },
    {
      template: "/v1/customers",
      pattern: /^\/v1\/customers$/,
      handlers: {
        GET: (req) => page(req, db.customers),
        POST: (req) => {
          const got = jsonBody(req, CUSTOMER_EXAMPLE);
          if (!got.ok) return got.res;
          const v = customerFields(got.value, "replace");
          if (!v.ok) return customerProblems(v.errors);
          const taken = clash(v.fields.email);
          if (taken) return taken;
          const row = { id: nextCustomer++, ...v.fields, signed_up: TODAY };
          db.customers.push(row);
          return json(201, row, [["Location", `/v1/customers/${row.id}`]]);
        },
      },
    },
    {
      template: "/v1/customers/{id}",
      pattern: /^\/v1\/customers\/([^/]+)$/,
      handlers: {
        GET: (_, [id]) => one(db.customers, "customer", id!),
        PUT: (req, [id]) => {
          const c = customer(id!);
          if (!c) return noCustomer(id!);
          const got = jsonBody(req, CUSTOMER_EXAMPLE);
          if (!got.ok) return got.res;
          const v = customerFields(got.value, "replace");
          if (!v.ok) return customerProblems(v.errors);
          const taken = clash(v.fields.email, c.id);
          if (taken) return taken;
          Object.assign(c, v.fields);
          return json(200, c);
        },
        PATCH: (req, [id]) => {
          const c = customer(id!);
          if (!c) return noCustomer(id!);
          const got = jsonBody(req, CUSTOMER_EXAMPLE, ["application/merge-patch+json", "application/json"]);
          if (!got.ok) return got.res;
          const v = customerFields(got.value, "patch", c);
          if (!v.ok) return customerProblems(v.errors);
          const taken = clash(v.fields.email, c.id);
          if (taken) return taken;
          Object.assign(c, v.fields);
          return json(200, c);
        },
        DELETE: (_, [id]) => {
          const c = customer(id!);
          if (!c) return noCustomer(id!);
          const orders = db.orders.filter((o) => o.customer_id === c.id).length;
          if (orders) return problem(409, `Customer ${c.id} has ${orders} order${orders === 1 ? "" : "s"}, so the shop keeps them.`);
          db.customers.splice(db.customers.indexOf(c), 1);
          return { status: 204, statusText: "No Content", headers: [], body: "" };
        },
      },
    },
    {
      template: "/v1/customers/{id}/orders",
      pattern: /^\/v1\/customers\/([^/]+)\/orders$/,
      handlers: {
        GET: (req, [id]) => {
          const c = customer(id!);
          return c ? page(req, db.orders.filter((o) => o.customer_id === c.id)) : noCustomer(id!);
        },
      },
    },
    { template: "/v1/reports/sales", pattern: /^\/v1\/reports\/sales$/, handlers: { GET: (req) => salesReport(req, db.orders) } },
    { template: "/v1/orders", pattern: /^\/v1\/orders$/, handlers: { GET: (req) => page(req, where(db.orders, req, "status")) } },
    {
      template: "/v1/orders/{id}",
      pattern: /^\/v1\/orders\/([^/]+)$/,
      handlers: {
        GET: (_, [id]) =>
          one(db.orders, "order", id!, (o) => ({
            ...o,
            items: db.orderItems.filter((i) => i.order_id === o.id).map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price })),
          })),
      },
    },
  ];
}

/** The methods a route answers: its own, with HEAD beside every GET. */
const methodsOf = (r: Route) => {
  const own = Object.keys(r.handlers);
  return own.includes("GET") ? ["GET", "HEAD", ...own.filter((m) => m !== "GET")] : own;
};

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** The route a path belongs to, by template, whatever the method. */
export function matchRoute(path: string): { template: string; methods: string[] } | null {
  const r = routes(EMPTY).find((x) => x.pattern.test(path));
  return r ? { template: r.template, methods: methodsOf(r) } : null;
}
const EMPTY: ShopData = { customers: [], products: [], orders: [], orderItems: [], staff: [] };

/** A fresh Tintelix Shop: the SQL seed's rows, served as JSON. Every shop starts the same and changes only itself. */
export function createShop(): Shop {
  const table = routes(shopData());
  return {
    handle(req) {
      const route = table.find((r) => r.pattern.test(req.path));
      if (!route)
        return problem(
          404,
          req.path === "/v1" || req.path.startsWith("/v1/")
            ? `There's no ${req.path} on the shop API.`
            : `There's no ${req.path} on the shop API. Every path starts with a version, like /v1/products.`,
        );
      const params = route.pattern.exec(req.path)!.slice(1);
      const head = req.method === "HEAD" && route.handlers.GET;
      const handler = head ? route.handlers.GET : route.handlers[req.method];
      if (!handler) {
        const allowed = methodsOf(route);
        return problem(405, `${req.path} can't take a ${req.method}. It allows ${list(allowed)}.`, [["Allow", allowed.join(", ")]]);
      }
      if (!takesJson(req)) return problem(406, "The shop answers in JSON only. Send Accept: application/json, or leave Accept off.");
      let res = handler(req, params);
      if ((req.method === "GET" || head) && res.status === 200) {
        const etag = etagOf(res.body);
        const cache: [string, string][] = [["ETag", etag], ["Cache-Control", "no-cache"]];
        const inm = header(req.headers, "If-None-Match");
        if (inm !== undefined && matches(inm, etag)) return { status: 304, statusText: "Not Modified", headers: cache, body: "" };
        res = { ...res, headers: [...res.headers, ...cache] };
      }
      return head ? { ...res, body: "" } : res;
    },
  };
}
