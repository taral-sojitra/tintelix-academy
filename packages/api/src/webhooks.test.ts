import { describe, expect, it } from "vitest";
import { b64, fromB64 } from "./crypto";
import { header, type HttpResponse } from "./http";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type Shop, type ShopOptions } from "./shop";
import { isoTime, NOW } from "./time";
import { RETRY_DELAYS, signWebhook } from "./webhooks";

const W: ShopOptions = { idempotency: true, webhooks: true };
const send = (shop: Shop, text: string): HttpResponse => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return shop.handle(p.requests[0]!);
};
const post = (shop: Shop, path: string, body: string, extra = "") => send(shop, `POST ${path}\nContent-Type: application/json${extra}\n\n${body}`);
const register = (shop: Shop, url: string, events = '["payment.captured"]') => post(shop, "/v1/webhooks", `{"url": "${url}", "events": ${events}}`);
const pay = (shop: Shop, extra = "") => post(shop, "/v1/payments", '{"order_id": 26, "amount": 7996}', extra);
const deliveries = (shop: Shop, id = 1) => JSON.parse(send(shop, `GET /v1/webhooks/${id}/deliveries`).body).data;
const offsets = (d: { attempts: { at: string }[] }) => d.attempts.map((a) => (Date.parse(a.at) / 1000) - NOW);

describe("base64 and signatures", () => {
  it("encodes standard base64 with padding (RFC 4648 §10)", () => {
    const enc = (s: string) => b64(new TextEncoder().encode(s));
    expect(["", "f", "fo", "foo", "foob", "fooba", "foobar"].map(enc)).toEqual(["", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"]);
    expect(new TextDecoder().decode(fromB64("Zm9vYmE=")!)).toBe("fooba");
    expect(fromB64("Zm9v!")).toBeNull();
  });

  it("signs as Standard Webhooks does (the spec's test vector)", () => {
    expect(signWebhook("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", 1614265330, '{"test": 2432232314}')).toBe("v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=");
  });
});

describe("registering a webhook", () => {
  it("returns the endpoint and its signing secret", () => {
    const r = register(createShop(W), "https://hooks.example/shipping");
    expect([r.status, header(r.headers, "Location")]).toEqual([201, "/v1/webhooks/1"]);
    const body = JSON.parse(r.body);
    expect(body).toMatchObject({ id: 1, url: "https://hooks.example/shipping", events: ["payment.captured"], created: isoTime(NOW) });
    expect(body.secret).toMatch(/^whsec_[A-Za-z0-9+/]{32}$/);
    expect(JSON.parse(register(createShop(W), "https://hooks.example/shipping").body).secret).toBe(body.secret);
  });

  it.each([
    ["an http address", '"http://hooks.example/shipping"', '["payment.captured"]', "url must start with https://hooks.example/"],
    ["another host", '"https://example.com/hook"', '["payment.captured"]', "url must start with https://hooks.example/"],
    ["no url", "null", '["payment.captured"]', "url must start with https://hooks.example/"],
    ["an unknown event", '"https://hooks.example/shipping"', '["order.shipped"]', "events must list one or more of: customer.created, payment.captured."],
    ["no events", '"https://hooks.example/shipping"', "[]", "events must list one or more of: customer.created, payment.captured."],
  ])("refuses %s with 422", (_, url, events, start) => {
    const r = post(createShop(W), "/v1/webhooks", `{"url": ${url}, "events": ${events}}`);
    expect(r.status).toBe(422);
    expect(JSON.parse(r.body).detail).toContain(start);
  });
});

describe("deliveries", () => {
  it("sends a signed Standard Webhooks request when the event happens", () => {
    const shop = createShop(W);
    const secret = JSON.parse(register(shop, "https://hooks.example/shipping").body).secret;
    expect(pay(shop).status).toBe(201);
    const [d, ...rest] = deliveries(shop);
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ event: "payment.captured", delivered: true, attempts: [{ at: isoTime(NOW), status: 200, ms: 120 }], next_attempt: null });
    expect(d.id).toMatch(/^msg_[A-Za-z0-9]{27}$/);
    expect(d.request.headers).toEqual({ "content-type": "application/json", "webhook-id": d.id, "webhook-timestamp": String(NOW), "webhook-signature": signWebhook(secret, d.id, NOW, d.request.body) });
    expect(JSON.parse(d.request.body)).toEqual({
      type: "payment.captured",
      timestamp: isoTime(NOW),
      data: { id: 1, order_id: 26, amount: 7996, status: "captured", created: isoTime(NOW) },
    });
  });

  it("sends only the events an endpoint asked for, and only events after it was registered", () => {
    const shop = createShop(W);
    post(shop, "/v1/customers", '{"name": "Meera Nair", "email": "meera@example.com", "city": "Pune"}');
    register(shop, "https://hooks.example/shipping");
    register(shop, "https://hooks.example/shipping", '["customer.created"]');
    post(shop, "/v1/customers", '{"name": "Arjun Rao", "email": "arjun@example.com", "city": "Kochi"}');
    expect(deliveries(shop, 1)).toEqual([]);
    const [d] = deliveries(shop, 2);
    expect(d.event).toBe("customer.created");
    expect(JSON.parse(d.request.body).data).toMatchObject({ name: "Arjun Rao", email: "arjun@example.com" });
  });

  it("sends nothing for a replayed payment", () => {
    const shop = createShop(W);
    register(shop, "https://hooks.example/shipping");
    pay(shop, '\nIdempotency-Key: "pay-26"');
    expect(header(pay(shop, '\nIdempotency-Key: "pay-26"').headers, "Idempotent-Replayed")).toBe("true");
    expect(deliveries(shop)).toHaveLength(1);
  });

  it("retries a failing endpoint on the schedule, as the clock passes each try", () => {
    const shop = createShop(W);
    register(shop, "https://hooks.example/down");
    pay(shop);
    let [d] = deliveries(shop);
    expect([d.delivered, d.attempts, d.next_attempt]).toEqual([false, [{ at: isoTime(NOW), status: 503, ms: 40 }], isoTime(NOW + 5)]);
    shop.wait!(5);
    [d] = deliveries(shop);
    expect(offsets(d)).toEqual([0, 5]);
    expect(d.next_attempt).toBe(isoTime(NOW + 305));
    shop.wait!(4 * 86400);
    [d] = deliveries(shop);
    expect(RETRY_DELAYS).toEqual([0, 5, 300, 1800, 7200, 18000, 36000, 50400, 72000, 86400]);
    expect(offsets(d)).toEqual([0, 5, 305, 2105, 9305, 27305, 63305, 113705, 185705, 272105]);
    expect([d.delivered, d.next_attempt]).toEqual([false, null]);
  });

  it("keeps one message id across tries, and signs each try with its own timestamp", () => {
    const shop = createShop(W);
    const secret = JSON.parse(register(shop, "https://hooks.example/flaky").body).secret;
    pay(shop);
    const first = deliveries(shop)[0];
    shop.wait!(305);
    const [d] = deliveries(shop);
    expect(d.attempts.map((a: { status: number }) => a.status)).toEqual([503, 503, 200]);
    expect([d.delivered, d.next_attempt, d.id]).toEqual([true, null, first.id]);
    expect(d.request.headers["webhook-timestamp"]).toBe(String(NOW + 305));
    expect(d.request.headers["webhook-signature"]).toBe(signWebhook(secret, d.id, NOW + 305, d.request.body));
    expect(d.request.headers["webhook-signature"]).not.toBe(first.request.headers["webhook-signature"]);
  });

  it("gives up on a slow endpoint at 15 seconds and counts it a failure", () => {
    const shop = createShop(W);
    register(shop, "https://hooks.example/slow");
    pay(shop);
    const [d] = deliveries(shop);
    expect(d.attempts).toEqual([{ at: isoTime(NOW), status: null, ms: 15000, error: "No reply within 15 seconds: the shop stopped waiting." }]);
    expect(d.next_attempt).toBe(isoTime(NOW + 20));
  });

  it("treats a receiver's 404 as a failure too", () => {
    const shop = createShop(W);
    register(shop, "https://hooks.example/nope");
    pay(shop);
    expect(deliveries(shop)[0].attempts[0].status).toBe(404);
  });

  it("answers 404 for an endpoint that doesn't exist", () => {
    expect(send(createShop(W), "GET /v1/webhooks/7/deliveries").status).toBe(404);
  });
});

describe("the webhooks shop", () => {
  it("lists and documents webhooks only when it has them", () => {
    expect(register(createShop({}), "https://hooks.example/shipping").status).toBe(404);
    const lines = endpoints(W).filter((e) => e.path.includes("webhooks")).map((e) => `${e.method} ${e.path}`);
    expect(lines).toEqual(["POST /v1/webhooks", "GET /v1/webhooks/{id}/deliveries"]);
    for (const e of endpoints(W)) expect(matchRoute(e.path.replace("{id}", "1"), W)?.methods, e.path).toContain(e.method);
    expect(Object.keys((openApiDocument(W) as { webhooks: object }).webhooks)).toEqual(["customer.created", "payment.captured"]);
    expect("webhooks" in (openApiDocument({}) as object)).toBe(false);
  });
});
