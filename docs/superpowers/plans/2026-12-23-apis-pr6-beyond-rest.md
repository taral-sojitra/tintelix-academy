# APIs PR 6: Beyond REST (lessons 18–20) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 18 (GraphQL), 19 (gRPC) and 20 (Webhooks), the last APIs module, with the shop switches they need: a GraphQL endpoint, Connect-protocol RPC calls a browser can make (gRPC itself shown as a recorded exchange), and webhook subscriptions that deliver signed events and retry.

**Architecture:** Three `ShopOptions` flags like PRs 3–5. `graphql` adds `POST /graphql`, served by a small pure-TypeScript GraphQL lexer, parser, validator and executor over the shop data, with naive resolvers whose database calls are counted in `extensions.sqlQueries`. `rpc` adds Connect unary procedures (`POST /tintelix.shop.v1.<Service>/<Method>`, JSON codec, proto3 JSON names), and a protobuf encoder lets content tests check the recorded gRPC bytes. `webhooks` adds `/v1/webhooks`; events from payments and customer sign-ups are delivered to simulated receivers on the shop clock, signed per Standard Webhooks, and retried on its schedule.

**Tech Stack:** TypeScript, Zod 4, React 19, Vitest 5, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md` (Non-goals: gRPC can't run fully live in a browser; the walkthrough shows the real exchange as recorded data, tasks cover what a browser can do, such as reading a `.proto`).

## Global Constraints

- Standards (checked Dec 2026):
  - GraphQL over HTTP: `application/graphql-response+json`; data returned → 2xx; a request that fails parsing or validation → 400 with `errors` and no `data`. Lessons claim nothing beyond that.
  - Connect protocol: unary `POST /<package>.<Service>/<Method>`, `Content-Type: application/json`, clients SHOULD send `Connect-Protocol-Version: 1`; success 200; errors non-200 with JSON `{code, message}`, `not_found` → 404, `invalid_argument` → 400. proto3 JSON: lowerCamelCase field names, original names also accepted, unknown fields refused, zero values left out.
  - Standard Webhooks: headers `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256 of "id.timestamp.body">`; secret `whsec_<base64>`; 2xx is success; retries at 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h after the first try.
- The shop's Accept check takes `+json` media types (`application/graphql-response+json`) as JSON.
- Per-task verification includes `pnpm typecheck`. Commit trailer and PR footer as before; no prettier; never commit `next-env.d.ts`, `AGENTS.md`, `e2e/__pycache__`.

## Review Focus

1. GraphQL: a field typo, a selection on a scalar, a missing selection on an object, a missing required argument, a wrong argument type and a missing required variable each get 400 with a message that names the problem and a line/column; none crash.
2. GraphQL: aliases, `__typename`, variables with defaults, comments and commas parse; two operations without `operationName` are refused.
3. Connect: an unknown field (ignored, so it reads as unset), a wrong type, a missing body or a non-JSON Content-Type gets a Connect error, never a 200; snake_case and lowerCamelCase both work.
4. Webhooks: deliveries due at a moment are made exactly once even when several requests come in between; the signature is reproducible from the secret.
5. A receiver that recovers stops the retries; one that never does stops after the last scheduled try.

---

### Task 1: GraphQL

**Files:** create `packages/api/src/graphql.ts` (+test); modify `shop.ts` (option, route, `+json` Accept), `reference.ts`, `openapi.ts`, schema.

- Schema (camelCase fields): `Query { product(id: Int!): Product, products(category: String, first: Int = 20): [Product!]!, customer(id: Int!): Customer, customers(city: String, first: Int = 20): [Customer!]!, order(id: Int!): Order }`; `Product { id name category price stock }`; `Customer { id name email city country signedUp orders(first: Int): [Order!]! }`; `Order { id orderedAt status total coupon customer: Customer! items: [OrderItem!]! }`; `OrderItem { product: Product! quantity unitPrice }`.
- `POST /graphql` with JSON `{query, variables?, operationName?}`; replies `application/graphql-response+json`. Success: 200 `{data, extensions: {sqlQueries: n}}`, each object resolver counting one database call. Errors in graphql-js wording: `Syntax Error: …`, `Cannot query field "nmae" on type "Product". Did you mean "name"?`, `Field "customer" of type "Customer" must have a selection of subfields. Did you mean "customer { ... }"?`, `Field "name" must not have a selection since type "String!" has no subfields.`, `Field "product" argument "id" of type "Int!" is required, but it was not provided.`, `Unknown argument "ids" on field "Query.product".`, `Int cannot represent non-integer value: "3"`, `Variable "$id" of required type "Int!" was not provided.`, `Variable "$id" is not defined.`, `Must provide operation name if query contains multiple operations.`; mutations, subscriptions and fragments get a plain sandbox message. Each error has `locations`. 400, no `data`.
- Not JSON, no `query`, or not `application/json` → 400 / 415 with `errors`.

### Task 2: Connect RPC and protobuf bytes

**Files:** create `packages/api/src/rpc.ts`, `packages/api/src/protobuf.ts` (+tests); modify `shop.ts`, `reference.ts`, `openapi.ts`, schema.

- `rpc` shop: `tintelix.shop.v1.ProductService/GetProduct {id}` → Product; `ProductService/ListProducts {category, pageSize}` → `{products}`; `OrderService/ListOrders {customerId}` → `{orders: [{id, customerId, orderedAt, status, total}]}`. Errors: `not_found` 404, `invalid_argument` 400 (a field of the wrong type, or a required one left unset; fields the `.proto` lacks are ignored, as Connect servers do — corrected after the final review), a `Connect-Protocol-Version` other than 1 → 400; non-POST → 405 `Allow: POST`; non-JSON content type → 415.
- `protobuf.ts`: `encodeMessage(fields)` for varint and length-delimited fields, `grpcFrame(bytes)`, `hex(bytes)`; vectors: field 1 = 150 → `08 96 01`; field 2 = "testing" → `12 07 74 65 73 74 69 6e 67`.

### Task 3: Webhooks

**Files:** create `packages/api/src/webhooks.ts` (+test); modify `crypto.ts` (standard base64), `shop.ts` (events from POST /v1/customers and payments), `reference.ts`, `openapi.ts` (top-level `webhooks`), schema.

- `POST /v1/webhooks {url, events}` → 201 `{id, url, events, secret: "whsec_…", created}`; URLs must be `https://hooks.example/…`; events `payment.captured`, `customer.created`.
- Receivers: `/shipping` 200 in 120 ms; `/down` 503; `/slow` answers after 20 s, and the shop gives up at 15 s; `/flaky` 503 twice, then 200.
- Each event makes one message (`msg_…`), payload `{type, timestamp, data}`, signed headers; attempts at 0, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h, made lazily when the clock passes them and stopping at the first 2xx.
- `GET /v1/webhooks/{id}/deliveries` → `{data: [{id, event, delivered, attempts: [{at, status, ms}], next_attempt, request: {headers, body}}], next: null}`.

### Task 4: Lesson 18, GraphQL

`content/apis/graphql/lesson.ts`, `shop: { graphql: true }`. Walk: `one-endpoint` concept; `ask-for-fields` (product 3 name and price); `nested` (Kabir with order totals and item product names: one request for three REST calls); `three-rest-calls` pattern (the same from REST, `### `-joined); `typo` watch-out (400 with "Did you mean"); `n-plus-one` predict (customers with orders → sqlQueries 21); `variables`; `dataloader` concept. Tasks: `just-two-fields`, `orders-in-one`, `use-a-variable`.

### Task 5: Lesson 19, gRPC

`content/apis/grpc/lesson.ts`, `shop: { rpc: true }`. Walk: `contract` concept (the `.proto`); `grpc-on-the-wire` recorded (HTTP/2, `application/grpc`, framed protobuf bytes, `grpc-status: 0` trailer); `bytes` concept; `connect-call` (GetProduct 3 as JSON); `zero-values` predict (Spice Box: `stock` left out); `wrong-field` watch-out (invalid_argument); `stream` recorded (server stream); `when-grpc` concept. Tasks: `get-product`, `list-orders`, `list-books`. A lesson test checks the recorded bytes against `protobuf.ts`.

### Task 6: Lesson 20, Webhooks

`content/apis/webhooks/lesson.ts`, `shop: { idempotency: true, webhooks: true }`. Walk: `polling` concept; `poll` (two empty polls a minute apart); `subscribe` (shipping, `customer.created`); `delivery` (subscribe, sign-up, deliveries → 200); `verify` concept (HMAC, timestamp, `webhook-id` dedupe); `retries` predict (`/down`, wait 1 h → 4 attempts); `slow` watch-out (`/slow` times out); `fast-2xx` concept. Tasks: `subscribe-shipping` (payment.captured), `see-the-delivery`, `wait-for-retry` (`/flaky`).

### Task 7: Smoke and the open count

`api_module5` for lessons 18–20; `api_subject` → 20 open; the count leaves `api_module4`.
