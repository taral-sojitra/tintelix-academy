import { shopData, type ShopData } from "@tintelix/sql/shop";
import { customerFields, customerProblems, emailOwner, jsonBody } from "./customers";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { graphqlEndpoint } from "./graphql";
import { keyRing, type KeyRing } from "./keys";
import { rpcEndpoint } from "./rpc";
import { webhooks, type Webhooks } from "./webhooks";
import { limiter } from "./limits";
import { paymentRoutes } from "./payments";
import { oauthServer, type OAuthServer } from "./oauth";
import { NOW } from "./time";
import { openApiDocument } from "./openapi";
import { LIST_PARAMS, paging, PRODUCT_SORTS, readParams, type Param, type ParamValues } from "./params";
import { json, problem } from "./reply";

export { problem, STATUS_TEXT } from "./reply";

export interface Shop {
  handle(req: HttpRequest): HttpResponse;
  /** Moves the shop's clock on, for a `### wait` in a run. */
  wait?(seconds: number): void;
}

/** What a lesson's shop has beyond the plain one. versioning: /v2/products, and deprecation headers on /v1/products. */
export interface ShopOptions {
  versioning?: boolean;
  /** Every request needs an app's key in X-API-Key, counted against a daily quota; adds /v1/keys. */
  apiKeys?: boolean;
  /** A sign-in server at /oauth/token issuing signed JWTs, and /v1/me routes that check them. */
  oauth?: boolean;
  /** Answers preflights, and lets the shop's own sites read replies with Access-Control-Allow-Origin. */
  cors?: boolean;
  /** 5 requests per 10 seconds per key (or for everyone, without keys): 429 with Retry-After past that. */
  rateLimit?: boolean;
  /** /v1/payments, where a repeated Idempotency-Key within 24 hours replays the first payment. */
  idempotency?: boolean;
  /** POST /graphql over the shop's data, counting its resolvers' database calls. */
  graphql?: boolean;
  /** The shop as a Connect RPC service: POST /tintelix.shop.v1.<Service>/<Method>. */
  rpc?: boolean;
  /** /v1/webhooks: signed event deliveries to practice receivers, retried on the shop's clock. */
  webhooks?: boolean;
}

/** The sites whose pages may read the shop's replies. */
const ALLOWED_ORIGINS = ["https://shop.tintelix.app", "https://admin.tintelix.app"];
/** Request headers a cross-origin page may send beyond the CORS-safelisted ones. */
const ALLOWED_HEADERS = new Set(["content-type", "authorization", "if-none-match", "idempotency-key", "x-api-key"]);
const PREFLIGHT_VARY: [string, string] = ["Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"];

/** The answer to an OPTIONS preflight: permission for an allowed origin and method, otherwise nothing a browser would accept. */
function preflight(req: HttpRequest, methods: string[]): HttpResponse {
  const origin = header(req.headers, "Origin")!;
  const method = header(req.headers, "Access-Control-Request-Method")!;
  const headers: [string, string][] = [];
  if (ALLOWED_ORIGINS.includes(origin) && methods.includes(method)) {
    const asked = (header(req.headers, "Access-Control-Request-Headers") ?? "").split(",").map((h) => h.trim().toLowerCase());
    const allowed = asked.filter((h) => ALLOWED_HEADERS.has(h));
    headers.push(["Access-Control-Allow-Origin", origin], ["Access-Control-Allow-Methods", methods.join(", ")]);
    if (allowed.length) headers.push(["Access-Control-Allow-Headers", allowed.join(", ")]);
    headers.push(["Access-Control-Max-Age", "600"]);
  }
  return { status: 204, statusText: "No Content", headers: [...headers, PREFLIGHT_VARY], body: "" };
}

/** A reply to a request that came with an Origin: Vary always, and the headers that let an allowed origin's page read it. */
function withCors(req: HttpRequest, res: HttpResponse): HttpResponse {
  const origin = header(req.headers, "Origin");
  if (origin === undefined) return res;
  const allow: [string, string][] = ALLOWED_ORIGINS.includes(origin) ? [["Access-Control-Allow-Origin", origin], ["Access-Control-Expose-Headers", "ETag, Location"]] : [];
  return { ...res, headers: [...res.headers, ...allow, ["Vary", "Origin"]] };
}

/** The shop's fixed today: what a new customer's signed_up says. */
const TODAY = "2026-11-01";
const PAGE = 20;


/** base64url of text's UTF-8 bytes, and back (null when it isn't). */
function b64url(text: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(code: string): string | null {
  try {
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

type Key = string | number;
interface Cursor {
  s: string;
  k: Key;
  i: number;
}

/** A cursor names the sort, the last item's key and its id. The default order (id) keeps PR 1's plain-id cursor. */
const cursorFor = (sort: string, key: Key, id: number) => (sort === "id" ? b64url(String(id)) : b64url(JSON.stringify({ s: sort, k: key, i: id })));
function readCursor(code: string): Cursor | null {
  const text = unb64url(code);
  if (text === null) return null;
  if (/^\d+$/.test(text)) return { s: "id", k: Number(text), i: Number(text) };
  try {
    const c = JSON.parse(text) as Cursor;
    return typeof c.s === "string" && (typeof c.k === "string" || typeof c.k === "number") && Number.isInteger(c.i) ? c : null;
  } catch {
    return null;
  }
}

/**
 * One page of a list, as the request's (already checked) sort, limit, cursor or offset ask: sorted by the key in the
 * asked direction, ties by id; a cursor starts strictly after the item it names, so items added elsewhere can't repeat
 * or skip one. `next` keeps the request's other query values.
 */
function page<T extends { id: number }>(req: HttpRequest, items: T[], values: ParamValues, names: string[], show: (row: T) => unknown = (r) => r): HttpResponse {
  const sort = typeof values.sort === "string" ? values.sort : "id";
  const desc = sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  const keyOf = (x: T) => (x as unknown as Record<string, Key>)[field]!;
  const order = (ka: Key, ia: number, kb: Key, ib: number) => (ka < kb ? (desc ? 1 : -1) : ka > kb ? (desc ? -1 : 1) : ia - ib);
  const sorted = [...items].sort((a, b) => order(keyOf(a), a.id, keyOf(b), b.id));
  const limit = typeof values.limit === "number" ? values.limit : PAGE;
  const code = new Map(req.query).get("cursor");
  if (code !== undefined && values.offset !== undefined) return problem(400, "Use cursor or offset, not both.");
  let rest = sorted;
  if (code !== undefined) {
    const c = readCursor(code);
    if (!c) return problem(400, "That cursor isn't one the shop gave out.");
    if (c.s !== sort) return problem(400, `That cursor belongs to a list sorted by ${c.s}. Keep the same sort when you follow it.`);
    rest = sorted.filter((x) => order(keyOf(x), x.id, c.k, c.i) > 0);
  } else if (typeof values.offset === "number") rest = sorted.slice(values.offset);
  const data = rest.slice(0, limit);
  let next: string | null = null;
  if (rest.length > limit) {
    const params = nextQuery(req, names);
    const last = data.at(-1)!;
    if (typeof values.offset === "number") params.set("offset", String(values.offset + limit));
    else params.set("cursor", cursorFor(sort, keyOf(last), last.id));
    next = `${req.path}?${params}`;
  }
  return json(200, { data: data.map(show), next });
}

/**
 * The query a list's `next` keeps: the list's own parameters in its table's order, then any others as written, so
 * requests that differ only in order get the same reply. The default sort is left out, and cursor or offset go last.
 */
function nextQuery(req: HttpRequest, names: string[]): URLSearchParams {
  const query = new Map(req.query);
  const out = new URLSearchParams();
  for (const name of names) {
    const v = query.get(name);
    if (v !== undefined && name !== "cursor" && name !== "offset" && !(name === "sort" && v === "id")) out.set(name, v);
  }
  for (const [k, v] of req.query) if (!names.includes(k)) out.append(k, v);
  return out;
}

/** A list route's handler: check the query against the list's parameters, filter, then page. */
function listed<T extends { id: number }>(params: Param[], rows: (values: ParamValues) => T[], show?: (row: T) => unknown) {
  return (req: HttpRequest): HttpResponse => {
    const got = readParams(req, params);
    return got.ok ? page(req, rows(got.values), got.values, params.map((p) => p.name), show) : got.res;
  };
}

type Product = ShopData["products"][number];
/** A product as /v2 shows it: the same fields in the same order, its price in paise with the currency named. */
const productV2 = (p: Product) => Object.fromEntries(Object.entries(p).map(([k, v]) => (k === "price" ? [k, { amount: Math.round(p.price * 100), currency: "INR" }] : [k, v])));
/** /v2's price filters, which are in paise, as the rupees the rows hold. */
const inRupees = (v: ParamValues): ParamValues => ({
  ...v,
  ...(typeof v.min_price === "number" ? { min_price: v.min_price / 100 } : {}),
  ...(typeof v.max_price === "number" ? { max_price: v.max_price / 100 } : {}),
});

/** v1 products' deprecation (RFC 9745), the date it goes (RFC 8594) and where to go instead (RFC 8288). */
const DEPRECATION = "@1793491200";
const SUNSET = "Wed, 30 Jun 2027 23:59:59 GMT";
const deprecated =
  (handler: Handler): Handler =>
  (req, params) => {
    const res = handler(req, params);
    const successor = req.path.replace(/^\/v1\//, "/v2/");
    return { ...res, headers: [...res.headers, ["Deprecation", DEPRECATION], ["Sunset", SUNSET], ["Link", `<${successor}>; rel="successor-version"`]] };
  };

export type Handler = (req: HttpRequest, params: string[]) => HttpResponse;
export interface Route {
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

/** Products that pass every filter given (GET's query and QUERY's body share these). */
function filterProducts(products: ShopData["products"], f: Record<string, unknown>) {
  const q = typeof f.q === "string" ? f.q.toLowerCase() : undefined;
  return products.filter(
    (p) =>
      (f.category === undefined || p.category === f.category) &&
      (q === undefined || p.name.toLowerCase().includes(q)) &&
      (f.min_price === undefined || p.price >= (f.min_price as number)) &&
      (f.max_price === undefined || p.price <= (f.max_price as number)) &&
      (f.in_stock === undefined || p.stock > 0 === f.in_stock),
  );
}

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
  const table = paging(PRODUCT_SORTS);
  const q = readParams(req, table);
  if (!q.ok) return q.res;
  return page(req, filterProducts(products, f), q.values, table.map((p) => p.name));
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
function salesReport(req: HttpRequest, orders: ShopData["orders"], oauth: OAuthServer | null): HttpResponse {
  const auth = header(req.headers, "Authorization");
  if (auth === undefined) return signIn("Sign in first: send Authorization: Bearer and your token.");
  const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  if (!m) return signIn("Send the token as Authorization: Bearer <token>.");
  // With a sign-in server, a JWT with reports:read will do too: that's how the report job gets in.
  const signed = oauth !== null && m[1]!.includes(".") ? oauth.verify(req, "reports:read") : null;
  if (signed && !signed.ok) return signed.res;
  const who = signed ? { staff: true, name: "" } : TOKENS[m[1]!];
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
  return accept.split(",").some((range) => {
    const type = range.split(";")[0]!.trim().toLowerCase();
    // application/graphql-response+json and other +json types are JSON too (RFC 6839).
    return ["*/*", "application/*", "application/json"].includes(type) || /^application\/[\w.-]+\+json$/.test(type);
  });
}

function routes(
  db: ShopData,
  options: ShopOptions = {},
  ring: KeyRing | null = options.apiKeys ? keyRing(TODAY, () => NOW) : null,
  oauth: OAuthServer | null = options.oauth ? oauthServer() : null,
  now: () => number = () => NOW,
  hooks: Webhooks | null = options.webhooks ? webhooks(now) : null,
): Route[] {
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
  const v1 = (handler: Handler) => (options.versioning ? deprecated(handler) : handler);
  const v2: Route[] = options.versioning
    ? [
        { template: "/v2/products", pattern: /^\/v2\/products$/, handlers: { GET: listed(LIST_PARAMS["/v2/products"]!, (v) => filterProducts(db.products, inRupees(v)), productV2) } },
        { template: "/v2/products/{id}", pattern: /^\/v2\/products\/([^/]+)$/, handlers: { GET: (_, [id]) => one(db.products, "product", id!, productV2) } },
      ]
    : [];
  const table: Route[] = [
    ...(ring?.routes ?? []),
    ...(oauth?.routes ?? []),
    ...(options.idempotency ? paymentRoutes(db, now) : []),
    ...(options.graphql ? [{ template: "/graphql", pattern: /^\/graphql$/, handlers: { POST: graphqlEndpoint(db) } }] : []),
    ...(hooks ? hooks.routes() : []),
    ...(options.rpc ? [{ template: "/tintelix.shop.v1.{Service}/{Method}", pattern: /^\/tintelix\.shop\.v1\.(\w+\/\w+)$/, handlers: { POST: rpcEndpoint(db) } }] : []),
    {
      template: "/v1/products",
      pattern: /^\/v1\/products$/,
      handlers: {
        GET: v1((req) => withHeader(listed(LIST_PARAMS["/v1/products"]!, (v) => filterProducts(db.products, v))(req), "Accept-Query", "application/json")),
        QUERY: (req) => withHeader(search(req, db.products), "Accept-Query", "application/json"),
      },
    },
    { template: "/v1/products/{id}", pattern: /^\/v1\/products\/([^/]+)$/, handlers: { GET: v1((_, [id]) => one(db.products, "product", id!)) } },
    ...v2,
    {
      template: "/v1/customers",
      pattern: /^\/v1\/customers$/,
      handlers: {
        GET: listed(LIST_PARAMS["/v1/customers"]!, (v) => db.customers.filter((c) => (v.city === undefined || c.city === v.city) && (v.country === undefined || c.country === v.country))),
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
          return c ? listed(LIST_PARAMS["/v1/customers/{id}/orders"]!, () => db.orders.filter((o) => o.customer_id === c.id))(req) : noCustomer(id!);
        },
      },
    },
    { template: "/v1/reports/sales", pattern: /^\/v1\/reports\/sales$/, handlers: { GET: (req) => salesReport(req, db.orders, oauth) } },
    {
      template: "/v1/orders",
      pattern: /^\/v1\/orders$/,
      handlers: { GET: listed(LIST_PARAMS["/v1/orders"]!, (v) => db.orders.filter((o) => (v.status === undefined || o.status === v.status) && (v.customer_id === undefined || o.customer_id === v.customer_id))) },
    },
    { template: "/v1/openapi.json", pattern: /^\/v1\/openapi\.json$/, handlers: { GET: () => json(200, openApiDocument(options)) } },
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
  if (!oauth) return table;
  // The signed-in customer's own routes: the token's sub says who, its scope says what's allowed.
  const customerItem = table.find((r) => r.template === "/v1/customers/{id}")!;
  const asMe = (scope: string, then: (req: HttpRequest, sub: string) => HttpResponse) => (req: HttpRequest) => {
    const v = oauth.verify(req, scope);
    return v.ok ? then(req, v.sub) : v.res;
  };
  return [
    ...table,
    {
      template: "/v1/me",
      pattern: /^\/v1\/me$/,
      handlers: { GET: asMe("profile", (_, sub) => one(db.customers, "customer", sub)), PATCH: asMe("profile:write", (req, sub) => customerItem.handlers.PATCH!(req, [sub])) },
    },
    {
      template: "/v1/me/orders",
      pattern: /^\/v1\/me\/orders$/,
      handlers: { GET: asMe("orders:read", (req, sub) => listed(LIST_PARAMS["/v1/me/orders"]!, () => db.orders.filter((o) => String(o.customer_id) === sub))(req)) },
    },
  ];
}

/** The methods a route answers: its own, with HEAD beside every GET. */
const methodsOf = (r: Route, cors = false) => {
  const own = Object.keys(r.handlers);
  return [...(own.includes("GET") ? ["GET", "HEAD", ...own.filter((m) => m !== "GET")] : own), ...(cors ? ["OPTIONS"] : [])];
};

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** The route a path belongs to, by template, whatever the method. */
export function matchRoute(path: string, options?: ShopOptions): { template: string; methods: string[] } | null {
  const r = routes(EMPTY, options).find((x) => x.pattern.test(path));
  return r ? { template: r.template, methods: methodsOf(r, options?.cors) } : null;
}
const EMPTY: ShopData = { customers: [], products: [], orders: [], orderItems: [], staff: [] };

/** A fresh Tintelix Shop: the SQL seed's rows, served as JSON. Every shop starts the same and changes only itself. */
export function createShop(options?: ShopOptions): Shop {
  const clock = { now: NOW };
  const ring = options?.apiKeys ? keyRing(TODAY, () => clock.now) : null;
  const limits = options?.rateLimit ? limiter(() => clock.now) : null;
  /** The rate-limit headers the reply to the request being answered carries. */
  let limitHeaders: [string, string][] = [];
  const take = (client: string, who: string): HttpResponse | null => {
    const t = limits!.take(client, who);
    if (!t.ok) return t.res;
    limitHeaders = t.headers;
    return null;
  };
  const hooks = options?.webhooks ? webhooks(() => clock.now) : null;
  const table = routes(shopData(), options, ring, undefined, () => clock.now, hooks);
  const cors = options?.cors ?? false;

  /** OPTIONS in a CORS shop: a preflight (which carries no key or token, so it comes before they're checked), or the methods. */
  const answerOptions = (req: HttpRequest, route: Route): HttpResponse =>
    header(req.headers, "Origin") !== undefined && header(req.headers, "Access-Control-Request-Method") !== undefined
      ? preflight(req, methodsOf(route))
      : withCors(req, { status: 204, statusText: "No Content", headers: [["Allow", methodsOf(route, true).join(", ")]], body: "" });

  const answer = (req: HttpRequest): HttpResponse => {
    limitHeaders = [];
    const res = answerRequest(req);
    // A new customer or payment is an event; a replayed payment is the same one again, so it isn't.
    if (hooks && req.method === "POST" && res.status === 201 && header(res.headers, "Idempotent-Replayed") === undefined) {
      const event = ({ "/v1/customers": "customer.created", "/v1/payments": "payment.captured" } as const)[req.path as "/v1/customers"];
      if (event) hooks.emit(event, JSON.parse(res.body));
    }
    return limitHeaders.length ? { ...res, headers: [...res.headers, ...limitHeaders] } : res;
  };

  const answerRequest = (req: HttpRequest): HttpResponse => {
    const route = table.find((r) => r.pattern.test(req.path));
    // The key first, then the rate limit, then the quota: a refused request spends neither.
    const refused = ring ? ring.check(req, limits ? (key) => take(key, "this key") : undefined) : limits ? take("everyone", "this client") : null;
    if (refused) return refused;
    if (!route)
      return problem(
        404,
        /^\/v\d+(\/|$)/.test(req.path)
          ? `There's no ${req.path} on the shop API.`
          : `There's no ${req.path} on the shop API. Every path starts with a version, like /v1/products.`,
      );
    const params = route.pattern.exec(req.path)!.slice(1);
    const head = req.method === "HEAD" && route.handlers.GET;
    const handler = head ? route.handlers.GET : route.handlers[req.method];
    if (!handler) {
      const allowed = methodsOf(route, cors);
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
  };

  return {
    wait(seconds) {
      clock.now += seconds;
    },
    handle(req) {
      if (!cors) return answer(req);
      const route = req.method === "OPTIONS" ? table.find((r) => r.pattern.test(req.path)) : undefined;
      return route ? answerOptions(req, route) : withCors(req, answer(req));
    },
  };
}
