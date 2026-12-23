import { shopData, type ShopData } from "@tintelix/sql/shop";
import type { HttpRequest, HttpResponse } from "./http";

/** The reason phrase sent with each status the shop uses. */
export const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved Permanently",
  302: "Found",
  304: "Not Modified",
  307: "Temporary Redirect",
  308: "Permanent Redirect",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  406: "Not Acceptable",
  409: "Conflict",
  410: "Gone",
  412: "Precondition Failed",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  428: "Precondition Required",
  429: "Too Many Requests",
  500: "Internal Server Error",
  501: "Not Implemented",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

export interface Shop {
  handle(req: HttpRequest): HttpResponse;
}

const PAGE = 20;
const MAX_PAGE = 100;

const reply = (status: number, contentType: string, body: string, extra: [string, string][] = []): HttpResponse => ({
  status,
  statusText: STATUS_TEXT[status] ?? "",
  headers: [["Content-Type", contentType], ...extra],
  body,
});
const json = (status: number, value: unknown, extra: [string, string][] = []) => reply(status, "application/json", JSON.stringify(value), extra);
/** RFC 9457 problem details: what went wrong, in a sentence. */
export const problem = (status: number, detail: string, extra: [string, string][] = []) =>
  reply(status, "application/problem+json", JSON.stringify({ type: "about:blank", title: STATUS_TEXT[status] ?? "Error", status, detail }), extra);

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

function routes(db: ShopData): Route[] {
  const byId = <T extends { id: number }>(rows: T[], raw: string) => (/^\d+$/.test(raw) ? rows.find((r) => r.id === Number(raw)) : undefined);
  const one = <T extends { id: number }>(rows: T[], noun: string, raw: string, show: (row: T) => unknown = (r) => r) => {
    const row = byId(rows, raw);
    return row ? json(200, show(row)) : problem(404, `No ${noun} has id ${decodedSegment(raw)}.`);
  };
  const where = <T,>(rows: T[], req: HttpRequest, field: keyof T & string) => {
    const want = new Map(req.query).get(field);
    return want === undefined ? rows : rows.filter((r) => r[field] === want);
  };
  return [
    { template: "/v1/products", pattern: /^\/v1\/products$/, handlers: { GET: (req) => page(req, where(db.products, req, "category")) } },
    { template: "/v1/products/{id}", pattern: /^\/v1\/products\/([^/]+)$/, handlers: { GET: (_, [id]) => one(db.products, "product", id!) } },
    { template: "/v1/customers", pattern: /^\/v1\/customers$/, handlers: { GET: (req) => page(req, db.customers) } },
    { template: "/v1/customers/{id}", pattern: /^\/v1\/customers\/([^/]+)$/, handlers: { GET: (_, [id]) => one(db.customers, "customer", id!) } },
    {
      template: "/v1/customers/{id}/orders",
      pattern: /^\/v1\/customers\/([^/]+)\/orders$/,
      handlers: {
        GET: (req, [id]) => {
          const c = byId(db.customers, id!);
          return c ? page(req, db.orders.filter((o) => o.customer_id === c.id)) : problem(404, `No customer has id ${decodedSegment(id!)}.`);
        },
      },
    },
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
      const res = handler(req, params);
      return head ? { ...res, body: "" } : res;
    },
  };
}
