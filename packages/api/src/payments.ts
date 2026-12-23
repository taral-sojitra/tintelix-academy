import type { ShopData } from "@tintelix/sql/shop";
import { jsonBody } from "./customers";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { readJson } from "./json";
import { json, problem } from "./reply";
import type { Route } from "./shop";
import { isoTime } from "./time";

interface Payment {
  id: number;
  order_id: number;
  amount: number;
  status: "captured";
  created: string;
}

/** How long the shop keeps an idempotency key: its own policy, as the draft leaves it to each API. */
const KEPT = 24 * 3600;
const EXAMPLE = '{"order_id": 26, "amount": 7996}';

/** JSON with its object keys sorted, so two ways of writing the same body match. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

/** What makes two requests "the same request" for a key: method, path, and the body as JSON when it is JSON. */
function fingerprint(req: HttpRequest): string {
  const read = readJson(req.body);
  return `${req.method} ${req.path} ${read.ok ? canonical(read.value) : req.body}`;
}

/** The key's value: an sf-string ("…") as draft-ietf-httpapi-idempotency-key-header-09 writes it, or a bare token, which many APIs take. */
function keyValue(raw: string): string {
  const m = /^"((?:[^"\\]|\\.)*)"$/.exec(raw.trim());
  return m ? m[1]!.replace(/\\(.)/g, "$1") : raw.trim();
}

/** /v1/payments: paying a placed order, with a repeated Idempotency-Key within 24 hours replaying the first reply. */
export function paymentRoutes(db: ShopData, now: () => number): Route[] {
  const payments: Payment[] = [];
  const kept = new Map<string, { fingerprint: string; response: HttpResponse; at: number }>();

  const create = (req: HttpRequest): HttpResponse => {
    const got = jsonBody(req, EXAMPLE);
    if (!got.ok) return got.res;
    const { order_id, amount } = got.value;
    if (!Number.isInteger(order_id) || typeof amount !== "number") return problem(422, "order_id must be a whole number, like 26, and amount a number, like 7996.");
    const order = db.orders.find((o) => o.id === order_id);
    if (!order) return problem(422, `No order has id ${order_id}.`);
    if (order.status !== "placed") return problem(422, `Order ${order.id} is ${order.status}: only placed orders take a payment.`);
    if (amount !== order.total) return problem(422, `amount must be the order's total, ${order.total}.`);
    const payment: Payment = { id: payments.length + 1, order_id: order.id, amount, status: "captured", created: isoTime(now()) };
    payments.push(payment);
    return json(201, payment, [["Location", `/v1/payments/${payment.id}`]]);
  };

  const pay = (req: HttpRequest): HttpResponse => {
    const raw = header(req.headers, "Idempotency-Key");
    if (raw === undefined) return create(req);
    const key = keyValue(raw);
    if (!key) return problem(400, 'An Idempotency-Key can\'t be empty: send a value that\'s new for each payment, like "8e03978e-40d5-43e8-bc93-6894a57f9324".');
    const print = fingerprint(req);
    const seen = kept.get(key);
    if (seen && now() - seen.at < KEPT) {
      if (seen.fingerprint !== print) return problem(422, "This Idempotency-Key was used for a different request. Use a new key for a new payment.");
      return { ...seen.response, headers: [...seen.response.headers, ["Idempotent-Replayed", "true"]] };
    }
    const res = create(req);
    // Only a payment that went through is kept: a refused attempt can be fixed and retried with the same key.
    if (res.status >= 200 && res.status < 300) kept.set(key, { fingerprint: print, response: res, at: now() });
    else kept.delete(key);
    return res;
  };

  return [
    { template: "/v1/payments", pattern: /^\/v1\/payments$/, handlers: { POST: pay } },
    {
      template: "/v1/payments/{id}",
      pattern: /^\/v1\/payments\/([^/]+)$/,
      handlers: {
        GET: (_, [id]) => {
          const payment = payments.find((p) => String(p.id) === id);
          return payment ? json(200, payment) : problem(404, `No payment has id ${id}.`);
        },
      },
    },
    {
      template: "/v1/orders/{id}/payments",
      pattern: /^\/v1\/orders\/([^/]+)\/payments$/,
      handlers: {
        GET: (_, [id]) =>
          db.orders.some((o) => String(o.id) === id) ? json(200, { data: payments.filter((p) => String(p.order_id) === id), next: null }) : problem(404, `No order has id ${id}.`),
      },
    },
  ];
}
