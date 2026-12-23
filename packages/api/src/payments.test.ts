import { describe, expect, it } from "vitest";
import { sendAll } from "./check";
import { header, type HttpResponse } from "./http";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type ShopOptions } from "./shop";

const I: ShopOptions = { idempotency: true };
const run = async (parts: string[], options: ShopOptions = I): Promise<HttpResponse[]> => {
  const p = parseRequests(parts.join("\n\n###"));
  if (!p.ok) throw new Error(p.message);
  return (await sendAll(createShop(options), p.requests)).map((x) => x.response);
};
const pay = (order: number, amount: number, key?: string, body?: string) =>
  `\nPOST /v1/payments\nContent-Type: application/json${key === undefined ? "" : `\nIdempotency-Key: ${key}`}\n\n${body ?? `{"order_id": ${order}, "amount": ${amount}}`}`;
const KEY = '"pay-26-a1"';
const body = (r: HttpResponse) => JSON.parse(r.body);
const detail = (r: HttpResponse) => [r.status, body(r).detail];
const count = async (parts: string[], order = 26) => body((await run([...parts, `\nGET /v1/orders/${order}/payments`])).at(-1)!).data.length;

describe("payments", () => {
  it("pays for a placed order", async () => {
    const [r] = await run([pay(26, 7996)]);
    expect(r!.status).toBe(201);
    expect(header(r!.headers, "Location")).toBe("/v1/payments/1");
    expect(body(r!)).toEqual({ id: 1, order_id: 26, amount: 7996, status: "captured", created: "2026-11-01T10:00:00Z" });
    expect(body((await run([pay(26, 7996), "\nGET /v1/payments/1"])).at(-1)!).amount).toBe(7996);
  });

  it("refuses a payment the order can't take", async () => {
    expect(detail((await run([pay(7, 6897)]))[0]!)).toEqual([422, "Order 7 is delivered: only placed orders take a payment."]);
    expect(detail((await run([pay(26, 7000)]))[0]!)).toEqual([422, "amount must be the order's total, 7996."]);
    expect(detail((await run([pay(99, 100)]))[0]!)).toEqual([422, "No order has id 99."]);
    expect(detail((await run([pay(26, 0, undefined, '{"order_id": "26", "amount": 7996}')]))[0]!)).toEqual([422, 'order_id must be a whole number, like 26, and amount a number, like 7996.']);
    expect(detail((await run(["\nGET /v1/payments/5"]))[0]!)).toEqual([404, "No payment has id 5."]);
  });

  it("charges twice when a retry has no key", async () => {
    expect(await count([pay(26, 7996), pay(26, 7996)])).toBe(2);
  });

  it("replays the first payment for a repeated key, however its JSON is written", async () => {
    const [first, again, spaced] = await run([pay(26, 7996, KEY), pay(26, 7996, KEY), pay(26, 0, KEY, '{ "amount":7996,\n  "order_id":26 }')]);
    expect([again!.status, again!.body, header(again!.headers, "Idempotent-Replayed"), header(again!.headers, "Location")]).toEqual([201, first!.body, "true", "/v1/payments/1"]);
    expect(header(first!.headers, "Idempotent-Replayed")).toBeUndefined();
    expect(body(spaced!).id).toBe(1);
    expect(await count([pay(26, 7996, KEY), pay(26, 7996, KEY)])).toBe(1);
    expect(body((await run([pay(26, 7996, "pay-26-a1"), pay(26, 7996, KEY)]))[1]!).id).toBe(1);
  });

  it("refuses a key reused for a different request", async () => {
    const r = (await run([pay(26, 7996, KEY), pay(28, 2596, KEY)]))[1]!;
    expect(detail(r)).toEqual([422, "This Idempotency-Key was used for a different request. Use a new key for a new payment."]);
    expect(await count([pay(26, 7996, KEY), pay(28, 2596, '"pay-28-b2"')], 28)).toBe(1);
  });

  it("keeps a key for 24 hours", async () => {
    expect(body((await run([pay(26, 7996, KEY), " wait 1439m" + pay(26, 7996, KEY)])).at(-1)!).id).toBe(1);
    const later = (await run([pay(26, 7996, KEY), " wait 24h" + pay(26, 7996, KEY)])).at(-1)!;
    expect([body(later).id, body(later).created, header(later.headers, "Idempotent-Replayed")]).toEqual([2, "2026-11-02T10:00:00Z", undefined]);
  });

  it("doesn't keep a refused attempt, so the fixed retry goes through", async () => {
    expect((await run([pay(26, 7000, KEY), pay(26, 7996, KEY)]))[1]!.status).toBe(201);
  });

  it("refuses an empty key", async () => {
    expect(detail((await run([pay(26, 7996, '""')]))[0]!)).toEqual([400, 'An Idempotency-Key can\'t be empty: send a value that\'s new for each payment, like "8e03978e-40d5-43e8-bc93-6894a57f9324".']);
  });

  it("lists and documents the payment endpoints only in their shop", async () => {
    expect((await run([pay(26, 7996)], {}))[0]!.status).toBe(404);
    const lines = endpoints(I).filter((e) => e.path.includes("payments")).map((e) => `${e.method} ${e.path}`);
    expect(lines).toEqual(["POST /v1/payments", "GET /v1/payments/{id}", "GET /v1/orders/{id}/payments"]);
    for (const e of endpoints(I)) expect(matchRoute(e.path.replace("{id}", "1"), I)?.methods, `${e.method} ${e.path}`).toContain(e.method);
    const op = (openApiDocument(I) as { paths: Record<string, Record<string, { parameters?: { name: string; in: string }[] }>> }).paths["/v1/payments"]!.post!;
    expect(op.parameters).toContainEqual(expect.objectContaining({ name: "Idempotency-Key", in: "header" }));
  });
});
