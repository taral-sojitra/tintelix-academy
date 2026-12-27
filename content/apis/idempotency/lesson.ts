import type { ApiLesson } from "@tintelix/schema";

/** A payment for an order, with an Idempotency-Key when one is given. */
const pay = (order: number, amount: number, key?: string) =>
  `POST /v1/payments\nContent-Type: application/json${key ? `\nIdempotency-Key: ${key}` : ""}\n\n{"order_id": ${order}, "amount": ${amount}}`;
const join = (...parts: string[]) => parts.join("\n\n###\n");
const PAY_26 = pay(26, 7996);
const KEY = '"pay-26-7f3a9c"';

/** Lesson 17: a payment retried after a timeout carries the same Idempotency-Key, so it's charged once (HLD's APIs plan). */
export const idempotencyLesson: ApiLesson = {
  id: "api-idempotency",
  home: "apis",
  slug: "idempotency",
  topic: "Idempotency",
  title: "Retry the payment, charge once",
  promise: "Make a retried payment safe with an Idempotency-Key, and see what happens without one, with a reused key, and after the key expires.",
  minutes: 12,
  level: 2,
  buildsOn: ["api-http-methods", "idempotency"],
  shop: { idempotency: true },
  walk: [
    {
      id: "unknown-outcome",
      tag: "concept",
      title: "A timeout doesn't say what happened",
      body: "The app sends a payment and the reply never comes: the phone lost signal, or the server took too long. Did the charge go through? The app can't tell. Retrying a GET is harmless; retrying a POST might do the thing twice.",
      summary: "The endpoint list, with POST /v1/payments, GET /v1/payments/{id} and GET /v1/orders/{id}/payments.",
    },
    {
      id: "pay",
      tag: "request",
      title: "One payment",
      body: "Order 26 is Aarav's, placed and waiting for ₹7,996. The app pays it: **201 Created**, and the payment is captured.",
      request: PAY_26,
      expect: { status: 201, headers: { Location: "/v1/payments/1" }, json: [{ pointer: "/id", equals: 1 }, { pointer: "/status", equals: "captured" }] },
      app: null,
      summary: 'POST /v1/payments for order 26 gets 201 Created: payment 1, ₹7,996, status captured, created 2026-11-01T10:00:00Z, with Location: /v1/payments/1.',
    },
    {
      id: "double-charge",
      tag: "predict",
      title: "Retry without a key",
      body: "The first reply is lost, so the app sends the same payment again. Then it lists the order's payments.",
      request: join(PAY_26, PAY_26, "GET /v1/orders/26/payments"),
      expect: { status: 200, items: 2 },
      app: null,
      predict: {
        ask: "How many payments does order 26 have?",
        options: ["1", "2"],
        answer: 1,
        of: "items",
        why: "Two: the server can't tell a retry from a new payment, so Aarav is charged ₹7,996 twice. POST isn't idempotent: doing it twice does it twice.",
      },
      summary: "Two identical payments and a list: order 26 now has two captured payments, 1 and 2, of ₹7,996 each.",
    },
    {
      id: "with-key",
      tag: "request",
      title: "The same key on every retry",
      body: "This time the payment carries an `Idempotency-Key`, a value the app made for this payment, and the retry repeats it. The shop recognises the key and sends back the first reply, marking it `Idempotent-Replayed: true`. Payment 1 again, and no second charge.",
      request: join(pay(26, 7996, KEY), pay(26, 7996, KEY)),
      hl: [3],
      expect: { status: 201, headers: { "Idempotent-Replayed": "true", Location: "/v1/payments/1" }, json: [{ pointer: "/id", equals: 1 }] },
      app: null,
      summary: "Two payments with the same Idempotency-Key: the second gets the first reply again, 201 Created for payment 1, with Idempotent-Replayed: true.",
    },
    {
      id: "different-body",
      tag: "watch-out",
      title: "One key, one payment",
      body: "Reusing a key for a different payment would be a bug in the app: the shop can't know which one you meant. So it refuses with **422**, as the IETF's Idempotency-Key draft suggests, and charges nothing.",
      request: join(pay(26, 7996, KEY), pay(28, 2596, KEY)),
      expect: { status: 422, json: [{ pointer: "/detail", equals: "This Idempotency-Key was used for a different request. Use a new key for a new payment." }] },
      app: null,
      summary: "A payment for order 26, then one for order 28 with the same key: 422 Unprocessable Content: This Idempotency-Key was used for a different request. Use a new key for a new payment.",
    },
    {
      id: "expiry",
      tag: "request",
      title: "Keys don't last for ever",
      body: "The draft leaves it to each API how long to keep a key; this shop keeps them **24 hours**. A `### wait 24h` line moves the sandbox's clock on a day, and the same key now makes a new payment. Retries belong within minutes, not days.",
      request: `${pay(26, 7996, KEY)}\n\n### wait 24h\n${pay(26, 7996, KEY)}`,
      expect: { status: 201, json: [{ pointer: "/id", equals: 2 }, { pointer: "/created", equals: "2026-11-02T10:00:00Z" }] },
      app: null,
      summary: "A payment with a key, a 24-hour wait, then the same payment and key: 201 Created for a new payment 2, created 2026-11-02T10:00:00Z.",
    },
    {
      id: "which-methods",
      tag: "concept",
      title: "Which requests need a key",
      body: "GET, HEAD, QUERY, PUT and DELETE are idempotent by HTTP's definition: sending one twice leaves the server as one would. POST and PATCH aren't, so those are what an `Idempotency-Key` is for. If a retry arrives while the first request is still being handled, the draft's answer is **409 Conflict**: unlike most 4xx, this one is worth sending again unchanged, after a short wait.",
      summary: "The endpoint list. POST /v1/payments takes an Idempotency-Key; GET, HEAD, QUERY, PUT and DELETE are idempotent as they are.",
    },
    {
      id: "one-key-per-payment",
      tag: "concept",
      title: "Make the key once, before trying",
      body: 'Make one key per payment before the first attempt, usually a random UUID like `"8e03978e-40d5-43e8-bc93-6894a57f9324"`. Keep it with the order, send it on every retry of that payment, and never use it for another. The draft writes the key as a quoted string; this shop takes it with or without the quotes.',
      summary: "The endpoint list again. One key per payment, made before the first try and repeated on each retry.",
    },
  ],
  syntax: {
    code: `POST /v1/payments\nContent-Type: application/json\nIdempotency-Key: "8e03978e-40d5-43e8-bc93-6894a57f9324"\n\n{"order_id": 26, "amount": 7996}`,
    notes: [
      "Same key + same request: the first reply comes back, nothing happens twice.",
      "Same key + a different request: 422. Still in progress: 409.",
      "Keys are kept for a while (24 hours here), then forgotten.",
    ],
  },
  mistake: "Making a new key for each retry. The server then sees two different payments and charges twice; the key must stay the same for every attempt at one payment.",
  tasks: [
    {
      id: "add-the-key",
      prompt: "The app retries this payment for order 28 when the reply is slow, and the retry charges again. Add an **Idempotency-Key** so the retry can't.",
      starter: join(pay(28, 2596), pay(28, 2596)),
      hint: 'Add the same header line to both requests, like Idempotency-Key: "pay-28-c41d".',
      solution: join(pay(28, 2596, '"pay-28-c41d"'), pay(28, 2596, '"pay-28-c41d"')),
      sends: ["Idempotency-Key"],
      headers: ["Idempotent-Replayed"],
      verify: "GET /v1/orders/28/payments",
    },
    {
      id: "same-key-on-retry",
      prompt: "This app makes a new key for each attempt, so the retry still charges twice. Fix the **retry** so order 28 is paid once.",
      starter: join(pay(28, 2596, '"pay-28-a1"'), pay(28, 2596, '"pay-28-a2"')),
      hint: "A retry repeats the first attempt's key.",
      solution: join(pay(28, 2596, '"pay-28-a1"'), pay(28, 2596, '"pay-28-a1"')),
      sends: ["Idempotency-Key"],
      headers: ["Idempotent-Replayed"],
      verify: "GET /v1/orders/28/payments",
    },
    {
      id: "new-payment-new-key",
      prompt: "After paying order 28, the app pays order 26 with the same key and gets **422**. Pay order 26 as the new payment it is.",
      starter: join(pay(28, 2596, '"pay-28-c41d"'), pay(26, 7996, '"pay-28-c41d"')),
      hint: "A different payment gets a different key.",
      solution: join(pay(28, 2596, '"pay-28-c41d"'), pay(26, 7996, '"pay-26-9b02"')),
      sends: ["Idempotency-Key"],
      verify: "GET /v1/orders/26/payments",
    },
  ],
  cheatsheet: [
    { heading: "The header", text: ['`Idempotency-Key: "<uuid>"` on POST or PATCH, the same on every retry of one operation.'] },
    { heading: "Replies", text: ["Repeat: the first reply again. Same key, different request: 422. First still running: 409. Missing where required: 400."] },
    { heading: "Here", text: ["Keys kept 24 hours; replays carry `Idempotent-Replayed: true`; `### wait 24h` lets the sandbox's time pass."] },
  ],
};
