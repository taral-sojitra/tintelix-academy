# APIs PR 5: Reliability (lessons 16–17) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 16 (Rate limiting) and 17 (Idempotency), with the shop switches the spec names: rate limits (429 with `Retry-After`) and idempotency keys kept for 24 hours, plus a way to let time pass in a run.

**Architecture:** A shop clock that starts at `NOW` and moves only when a run says `### wait 10s`: the parser reads the wait from the separator line, `sendAll` calls `shop.wait(seconds)` before the request, and the exchange list says it waited. A `rateLimit` option adds a fixed-window limiter (5 requests per 10 s per client) after the key check and before the quota, with draft RateLimit headers. An `idempotency` option adds `/v1/payments` and replays a payment for a repeated `Idempotency-Key` within 24 hours.

**Tech Stack:** TypeScript, Zod 4, React 19, Vitest 5, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md` ("rate limits (429 with Retry-After), idempotency keys kept for 24 hours").

## Global Constraints

- Clock: starts at `NOW = 1793527200` (10:00:00 UTC, 2026-11-01); only `### wait <n>s|m|h` (1 s to 7 days) moves it. OAuth tokens keep using the fixed `NOW`.
- Standards (verified Dec 2026): RateLimit header fields are draft-ietf-httpapi-ratelimit-headers-12: `RateLimit-Policy: "burst";q=5;w=10`, `RateLimit: "burst";a=<available>;w=<seconds>`. Idempotency-Key is draft-ietf-httpapi-idempotency-key-header-09: an sf-string (`"…"`); 400 missing, 422 reused with another payload, 409 still in progress; expiry is the API's own policy. 429 is RFC 6585, `Retry-After` RFC 9110 §10.2.3. Lessons call both header specs drafts.
- Placed (unpaid) orders: 26 (₹7,996) and 28 (₹2,596). Keys from lesson 13: `tx_live_9f2c4e7a1b`, `tx_test_5d81c3` (quota 5/day).
- Per-task verification includes `pnpm typecheck`. Commit trailer and PR footer as before; no prettier; never commit `next-env.d.ts`, `AGENTS.md`, `e2e/__pycache__`.

## Review Focus

1. A wait that lands exactly on the window's end (10 s after its start) starts a new window; 9 s doesn't.
2. A refused request (401, rate-limited 429) doesn't spend the quota or the limit.
3. A repeated key with the same JSON written differently (spacing, key order) replays; a different amount gets 422.
4. A key reused after exactly 24 hours is a new payment; 23 h 59 m still replays.
5. `### wait` text that isn't a wait (`### wait`, `### wait ten`, `### wait 8d`) is a clear parse error; `### anything else` still just separates.

---

### Task 1: Waits and the shop clock

**Files:** `packages/api/src/http.ts` (`HttpRequest.wait?: number`), `parse.ts`, `shop.ts` (`Shop.wait(seconds)`, clock), `check.ts` (`sendAll` waits), `keys.ts` (quota `Retry-After` from the clock), `apps/web/ui/api/ExchangeView.tsx` (label), tests.

- `### wait 10s`, `### wait 2m`, `### wait 25h` (case-insensitive) set the next request's `wait` in seconds; `### wait` with anything else → `Write a wait as ### wait 10s, with s, m or h, up to 7 days.`; other text after `###` is ignored as before.
- `sendAll` calls `shop.wait(req.wait)` before sending. The quota's `Retry-After` is midnight UTC minus the clock (50400 at 10:00, 50390 after `### wait 10s`).
- The exchange list label reads `Request 6: GET /v1/products/5, after a 10 s wait`.

### Task 2: Rate limits

**Files:** create `packages/api/src/limits.ts` (+test); modify `shop.ts`, `keys.ts` (a hook between the key check and the quota), schema `ApiLesson.shop.rateLimit`.

- `rateLimit` shop: 5 requests per fixed 10-second window per client (the `X-API-Key` value, or one shared client without keys). Windows align to multiples of 10 s of the clock.
- Every counted reply carries `RateLimit-Policy: "burst";q=5;w=10` and `RateLimit: "burst";a=<left>;w=<seconds to window end>`.
- Over the limit: 429, `Retry-After: <seconds to window end>`, `RateLimit: "burst";a=0;w=<same>`, detail `Slow down: this key may make 5 requests every 10 seconds. Try again in <n> seconds.` (`this client` without keys). Not counted against the limit or the quota.
- Order: CORS preflight → key check → limit → quota → route.

### Task 3: Payments with idempotency keys

**Files:** create `packages/api/src/payments.ts` (+test); modify `shop.ts`, `reference.ts`, `openapi.ts`, schema `ApiLesson.shop.idempotency`.

- `idempotency` shop: `POST /v1/payments` `{"order_id", "amount"}` → 201 `{id, order_id, amount, status: "captured", created: <ISO clock>}`, `Location: /v1/payments/<id>`; 404 no order; 422 `Order 7 is delivered: only placed orders take a payment.`; 422 `amount must be the order's total, 7996.` `GET /v1/payments/{id}`, `GET /v1/orders/{id}/payments`.
- `Idempotency-Key` (sf-string; a bare token is taken too; empty → 400): same key + same request (method, path, parsed JSON) within 24 h → the first 2xx reply again plus `Idempotent-Replayed: true`; same key + different request → 422 `This Idempotency-Key was used for a different request. Use a new key for a new payment.`; after 24 h the key is forgotten. Only 2xx replies are kept.
- Endpoint lines and OpenAPI operations (with the `Idempotency-Key` header parameter) for the three routes.

### Task 4: Lesson 16, Rate limiting

`content/apis/rate-limiting/lesson.ts`, `shop: { apiKeys: true, rateLimit: true }`. Walk: `why-limits` concept; `headers` (one GET → `a=4;w=10`); `too-fast` predict (6 GETs → 429, Retry-After 10); `wait` (5 GETs, `### wait 10s`, GET product 5 → 200 `a=4`); `quota-not-limit` watch-out (test key 5 GETs, wait 10 s, 6th → quota 429, Retry-After 50390); `per-client` (5 storefront GETs, then the test key → 200); `backoff` concept; `fewer-requests` pattern (`GET /v1/products?limit=6`). Tasks: `wait-long-enough` (product 7; starter waits 5 s), `other-budget` (product 12; starter's 6th on the storefront key), `one-list` (customers 1–6 → `GET /v1/customers?limit=6`).

### Task 5: Lesson 17, Idempotency

`content/apis/idempotency/lesson.ts`, `shop: { idempotency: true }`. Walk: `unknown-outcome` concept; `pay` (order 26 → 201); `double-charge` predict (two POSTs, no key, then GET order 26's payments → 2); `with-key` (two POSTs, same key → second 201 with `Idempotent-Replayed: true`, id 1); `different-body` watch-out (same key for order 28 → 422); `expiry` (key, `### wait 25h`, same key → new payment id 2); `which-methods` concept; `one-key-per-payment` concept. Tasks: `add-the-key` (order 28; two POSTs; verify payments → 1; `sends: ["Idempotency-Key"]`), `same-key-on-retry` (starter's keys differ), `new-payment-new-key` (pay 28 then 26 with a fresh key).

### Task 6: Smoke and the open count

`api_module4`: lesson 16's `wait` step shows the waited request label and `200 OK`; lesson 17's task `add-the-key` solves through the worker with the header sent; `/apis` shows 17 open; `api_subject` → 17, and the open count leaves `api_module3`.
