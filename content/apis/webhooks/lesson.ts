import type { ApiLesson } from "@tintelix/schema";

/** Registers a practice receiver for one event. */
const register = (receiver: string, event: string) => `POST /v1/webhooks\nContent-Type: application/json\n\n{"url": "https://hooks.example/${receiver}", "events": ["${event}"]}`;
const SIGN_UP = 'POST /v1/customers\nContent-Type: application/json\n\n{"name": "Meera Nair", "email": "meera.nair@example.com", "city": "Pune"}';
const PAY_26 = 'POST /v1/payments\nContent-Type: application/json\n\n{"order_id": 26, "amount": 7996}';
const DELIVERIES = "GET /v1/webhooks/1/deliveries";
const join = (...parts: string[]) => parts.join("\n\n###\n");
/** A wait, then a request: `### wait` moves the sandbox's clock on. */
const after = (wait: string, request: string) => `\n\n### wait ${wait}\n${request}`;

/** Lesson 20: the shop calls you when something happens, signed, and retries until you answer 2xx (HLD's APIs plan). */
export const webhooksLesson: ApiLesson = {
  id: "api-webhooks",
  home: "apis",
  slug: "webhooks",
  topic: "Webhooks",
  title: "Don't call us, we'll call you",
  promise: "Register a URL for an event, read the signed request the shop sends, and watch it retry when the receiver fails or is too slow.",
  minutes: 12,
  level: 2,
  buildsOn: ["api-http-methods", "api-headers"],
  shop: { idempotency: true, webhooks: true },
  walk: [
    {
      id: "polling",
      tag: "concept",
      title: "Asking over and over",
      body: "The shipping service needs to know when an order is paid. It could ask the shop every minute, which is **polling**, and most answers would be \"nothing new\". A **webhook** turns that round: you give the shop a URL, and the shop sends a request to it when the thing happens.",
      summary: "The endpoint list, with POST /v1/webhooks to register a URL and GET /v1/webhooks/{id}/deliveries to see what was sent.",
    },
    {
      id: "poll",
      tag: "request",
      title: "Two polls, nothing new",
      body: "Two polls for order 26's payments, a minute apart. Both come back empty: two wasted requests, and when the payment does arrive, it can wait up to a minute to be noticed.",
      request: `GET /v1/orders/26/payments${after("1m", "GET /v1/orders/26/payments")}`,
      expect: { status: 200, items: 0 },
      app: null,
      summary: "GET /v1/orders/26/payments, a one-minute wait, and the same GET: 200 with no payments both times.",
    },
    {
      id: "subscribe",
      tag: "request",
      title: "Give the shop your URL",
      body: "Register a URL and the events it wants. The shop answers with a **signing secret**, `whsec_` and then base64, known only to you and the shop. Its requests to your URL will be signed with it.",
      request: register("shipping", "customer.created"),
      hl: [4],
      expect: {
        status: 201,
        headers: { Location: "/v1/webhooks/1" },
        json: [
          { pointer: "/events", equals: ["customer.created"] },
          { pointer: "/secret", exists: true },
        ],
      },
      app: null,
      summary: "POST /v1/webhooks for https://hooks.example/shipping and customer.created gets 201 Created: webhook 1, with a secret starting whsec_.",
    },
    {
      id: "delivery",
      tag: "request",
      title: "The shop calls you",
      body: "Meera signs up, and the shop at once POSTs a `customer.created` event to the URL. The deliveries list shows the request it sent: a JSON body with `type`, `timestamp` and `data`, and the headers `webhook-id`, `webhook-timestamp` and `webhook-signature`. /shipping answered 200 in 120 ms, so it's delivered.",
      request: join(register("shipping", "customer.created"), SIGN_UP, DELIVERIES),
      expect: {
        status: 200,
        items: 1,
        json: [
          { pointer: "/data/0/event", equals: "customer.created" },
          { pointer: "/data/0/delivered", equals: true },
          { pointer: "/data/0/attempts/0/status", equals: 200 },
          { pointer: "/data/0/request/headers/webhook-signature", exists: true },
        ],
      },
      app: null,
      summary:
        "Register, a new customer, then the deliveries: one customer.created delivery, delivered on the first try with 200 in 120 ms, and the request sent, with webhook-id, webhook-timestamp and webhook-signature headers and Meera's record in data.",
    },
    {
      id: "verify",
      tag: "concept",
      title: "Check it came from the shop",
      body: "Anyone can POST to your URL, so check the signature: HMAC-SHA256 of `webhook-id.webhook-timestamp.body`, keyed by the secret (the base64 after `whsec_`, decoded), then base64, must equal the value after `v1,`. Refuse a timestamp more than a few minutes old, so an old request can't be replayed, and remember the `webhook-id`s you've handled, because a retry sends the same one.",
      summary: "The endpoint list. A receiver checks webhook-signature against its own HMAC, checks webhook-timestamp is recent, and skips webhook-ids it has seen.",
    },
    {
      id: "retries",
      tag: "predict",
      title: "When the receiver is down",
      body: "This time the URL is /down, which answers 503 every time. Meera signs up, and an hour passes.",
      request: `${join(register("down", "customer.created"), SIGN_UP)}${after("1h", DELIVERIES)}`,
      expect: {
        status: 200,
        json: [
          { pointer: "/data/0/delivered", equals: false },
          { pointer: "/data/0/attempts/3/status", equals: 503 },
          { pointer: "/data/0/attempts/4", exists: false },
          { pointer: "/data/0/next_attempt", equals: "2026-11-01T12:35:05Z" },
        ],
      },
      app: null,
      predict: {
        ask: "An hour later, how many times has the shop tried?",
        options: ["1", "4", "60"],
        answer: 1,
        of: "free",
        why: "4: at once, then 5 seconds, 5 minutes and 30 minutes after each failure. The gaps keep growing, to 2, 5, 10, 14, 20 and 24 hours, so a receiver that's down for a day still gets the event: ten tries in all.",
      },
      summary: "Register /down, a new customer, a one-hour wait, then the deliveries: not delivered, four tries that each got 503, and the next try due at 2026-11-01T12:35:05Z.",
    },
    {
      id: "slow",
      tag: "watch-out",
      title: "Too slow counts as failed",
      body: "/slow does its work before answering, which takes 20 seconds. The shop stops waiting at 15 and counts it a failure, so it will send the event again, and the work may happen twice.",
      request: join(register("slow", "customer.created"), SIGN_UP, DELIVERIES),
      expect: {
        status: 200,
        json: [
          { pointer: "/data/0/attempts/0/status", equals: null },
          { pointer: "/data/0/attempts/0/error", equals: "No reply within 15 seconds: the shop stopped waiting." },
          { pointer: "/data/0/next_attempt", equals: "2026-11-01T10:00:20Z" },
        ],
      },
      app: null,
      summary: "Register /slow, a new customer, then the deliveries: the first try got no reply within 15 seconds, and the next is due at 2026-11-01T10:00:20Z.",
    },
    {
      id: "fast-2xx",
      tag: "concept",
      title: "Answer fast, work later",
      body: "So a receiver checks the signature, stores the event, answers **2xx** at once, and does the work afterwards from a queue. Retries can bring an event twice, so the work must be safe to repeat: skip any `webhook-id` already handled, the same idea as the Idempotency-Key in the Idempotency lesson.",
      summary: "The endpoint list again. Verify, store, answer 2xx within the timeout, then do the work; skip repeated webhook-ids.",
    },
  ],
  syntax: {
    code: register("shipping", "payment.captured"),
    notes: [
      "The shop POSTs each event to your URL: type, timestamp and data, signed in webhook-signature.",
      "Any 2xx means it arrived. Anything else, or no reply in 15 seconds, and it tries again, with growing gaps.",
      "Check the signature and the timestamp, skip repeated webhook-ids, and answer 2xx fast.",
    ],
  },
  mistake: "Doing the work before answering. A slow receiver times out, the sender retries, and the work happens twice; answer 2xx at once, work from a queue, and skip webhook-ids you've already seen.",
  tasks: [
    {
      id: "subscribe-shipping",
      prompt: "This registers the shipping service for new customers, but it needs to hear about **payments**. Register `https://hooks.example/shipping` for **payment.captured** instead.",
      starter: register("shipping", "customer.created"),
      hint: "Change the event in the events list.",
      solution: register("shipping", "payment.captured"),
    },
    {
      id: "see-the-delivery",
      prompt: "The shipping service is registered and order 26 gets paid. Add a request at the end that shows what the shop **sent** it.",
      starter: join(register("shipping", "payment.captured"), PAY_26),
      hint: "The endpoint list has a GET for a webhook's deliveries; this one is webhook 1.",
      solution: join(register("shipping", "payment.captured"), PAY_26, DELIVERIES),
    },
    {
      id: "wait-for-retry",
      prompt: "/flaky fails twice, then works. The deliveries list below still shows a failure. Let enough time pass that the payment event has **gone through**, then list the deliveries.",
      starter: join(register("flaky", "payment.captured"), PAY_26, DELIVERIES),
      hint: "Put a ### wait line before the last request. The third try comes 5 minutes and 5 seconds after the first.",
      solution: `${join(register("flaky", "payment.captured"), PAY_26)}${after("6m", DELIVERIES)}`,
    },
  ],
  cheatsheet: [
    { heading: "Register", text: ['`POST /v1/webhooks` with `{"url": "https://…", "events": ["payment.captured"]}`; keep the `whsec_` secret.'] },
    { heading: "Each delivery", text: ["A POST with `{type, timestamp, data}` and `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC>`."] },
    { heading: "Receiving", text: ["Verify, check the timestamp, skip seen webhook-ids, answer 2xx within the timeout, work later. Failures are retried, ten tries in all, for about three days."] },
  ],
};
