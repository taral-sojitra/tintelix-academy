# APIs PR 3: Designing REST APIs (lessons 7–12) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 7–12 (REST, Endpoints and resources, Query and path parameters, Pagination, Versioning, OpenAPI docs), with the shop features they need: query filters and sorting checked from one parameter table, offset and keyset-cursor paging for any sort, a per-lesson `/v2` with deprecation headers, and an OpenAPI 3.2.1 document generated from the same description as the endpoint list.

**Architecture:** One description of the API in `packages/api` (endpoints, query parameters, schemas) feeds three things: the router's parameter checks, the endpoint list the page shows, and `GET /v1/openapi.json`. Lessons that need a different shop (lesson 11's `/v2`) say so in `ApiLesson.shop`, which every runner passes to `createShop`.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md`

## Global Constraints

- Everything in PR 1's and PR 2's Global Constraints still holds; lessons 1–6 keep passing unchanged.
- Default lists (sorted by id, ascending) keep PR 1's cursor format (`MjA` for "after 20"), so existing links and tests stand.
- Query parameter errors are 400 problem details naming the parameter and what it takes.
- Unknown query parameters are ignored (lesson 9 teaches that as a trap).
- `/v2` and the deprecation headers exist only in a shop made with `{ versioning: true }`: `Deprecation: @1793491200` (2026-11-01, RFC 9745), `Sunset: Wed, 30 Jun 2027 23:59:59 GMT` (RFC 8594), `Link: </v2/products…>; rel="successor-version"`, on `/v1/products` and `/v1/products/{id}` replies.
- The OpenAPI document says `"openapi": "3.2.1"` and puts QUERY under the path item's `query` field.
- The PR targets `main`, built on PR 2's branch (#153 open), as before.

## Review Focus

1. A cursor followed with a different `sort` (or with `offset` beside it) gets a 400 that says so, never a wrong page. (Task 2)
2. Sorting by a key with ties (price, city) pages without skipping or repeating an item across pages. (Task 2)
3. Numbers in a query string: `max_price=1000.50`, `max_price=-1`, `max_price=1e3`, `customer_id=3.5` give either the right list or a clear 400, never NaN filtering. (Task 2)
4. A lesson with `versioning` and one without, open one after the other in the same tab, each get their own shop. (Task 3)
5. Every endpoint the router answers appears in the OpenAPI document with its query parameters, and nothing else does. (Task 4)

---

### Task 1: Parser — a space in the path

**Files:** Modify `packages/api/src/parse.ts`, `packages/api/src/parse.test.ts`.

- [ ] **Step 1: Failing tests:** `GET /v1/products?q=water bottle` → line 1, "The path ends at the first space. Write a space inside it as %20, like ?q=water%20bottle."; `GET /v1/products extra words` the same; `GET /v1/products HTTP/1.0` still gets the version message; `GET` alone still gets the method-and-path message.
- [ ] **Step 2–5:** run (FAIL), implement, run (PASS), commit `feat(api): say how to write a space in a path`.

### Task 2: Query parameters, sorting and paging from one table

**Files:** Create `packages/api/src/params.ts`, `packages/api/src/params.test.ts`; modify `packages/api/src/shop.ts`, `packages/api/src/shop.test.ts` where PR 1's expectations change.

**Interfaces:** Produces `interface Param { name: string; type: "string" | "number" | "integer" | "boolean"; enum?: string[]; minimum?: number; maximum?: number; does: string }`; `LIST_PARAMS: Record<string, Param[]>` keyed by route template (`/v1/products`, `/v1/customers`, `/v1/orders`, `/v1/customers/{id}/orders`); `readParams(req, params): { ok: true; values: Record<string, string | number | boolean> } | { ok: false; res: HttpResponse }`.

| Route | Filters | sort values |
|---|---|---|
| `/v1/products` | `category`, `q` (name contains, any case), `min_price`, `max_price` (numbers), `in_stock` (`true`/`false`) | `id -id name -name price -price` |
| `/v1/customers` | `city`, `country` | `id -id name -name signed_up -signed_up` |
| `/v1/orders` | `status`, `customer_id` (integer) | `id -id ordered_at -ordered_at total -total` |
| `/v1/customers/{id}/orders` | — | as `/v1/orders` |

Every list also takes `limit` (integer 1–100, default 20), `cursor`, `offset` (integer ≥ 0).

Copy (400s): "max_price must be a number, like 1000."; "customer_id must be a whole number, like 3."; "in_stock must be true or false."; "sort must be one of: id, -id, name, -name, price, -price."; PR 1's limit message stays; "offset must be a whole number, 0 or more."; "Use cursor or offset, not both."; "That cursor belongs to a list sorted by -id. Keep the same sort when you follow it."; PR 1's "That cursor isn't one the shop gave out." for one it can't read.

Paging: sort by the key in the asked direction, ties broken by id ascending. A cursor names the sort, the last item's key and id (default sort: PR 1's plain-id cursor); the next page holds the items strictly after it, so new items elsewhere can't repeat or skip one. `offset` slices, and its `next` is the same query with `offset` moved on. `next` keeps the request's other query values either way.

- [ ] **Step 1: Failing tests** (`params.test.ts`, through `createShop().handle`):
  - filters: `?category=Electronics&max_price=2000` → Wireless Earbuds, Power Bank, USB-C Cable; `?q=WATER%20bottle` → Steel Water Bottle; `?in_stock=false` → Spice Box; `/v1/customers?city=Mumbai` → Kabir Mehta, Riya Sen; `?country=UK` → Leela Bose; `/v1/orders?customer_id=3` → the 7 ids.
  - sort: `/v1/products?category=Electronics&sort=-price` → Smart Watch first; `sort=name` → Bluetooth Speaker first; ties: `/v1/products?sort=price&limit=2` paged to the end lists all 15 once, in (price, id) order (Review Focus 2).
  - each 400 above; Review Focus 3 inputs (`1000.50` filters, `-1` gives none, `1e3` → 400 number message, `customer_id=3.5` → 400 whole-number message).
  - offset: `/v1/orders?limit=5&offset=5` → ids 6–10, `next` `/v1/orders?limit=5&offset=10`; last page `next: null`.
  - the newest-first problem: on one shop, `/v1/customers?sort=-id&limit=5` (ids 20–16); POST a customer; `…&offset=5` starts at 16 (repeat), while following page 1's cursor starts at 15.
  - cursor with another sort, and cursor with offset → the 400s (Review Focus 1); PR 1's `/v1/orders?cursor=MjA` still gives ids 21–40.
- [ ] **Step 2–5:** run (FAIL), implement (`page()` takes the route's sort keys), run `pnpm vitest run packages/api content/apis` (PASS), commit `feat(api): filters, sorting and paging from one parameter table`.

### Task 3: A shop per lesson: `/v2` and deprecation headers

**Files:** Modify `packages/api/src/shop.ts`, `packages/api/src/reference.ts`, `packages/api/src/check.ts`, `packages/api/src/walk.ts` (+ tests); `packages/schema/src/api.ts` (+ test); `content/apis/apis.content.test.ts`; `apps/web/ui/api/ApiWalkthrough.tsx`, `ApiLessonView.tsx`, `ApiReference.tsx` (+ tests).

**Interfaces:** Produces `interface ShopOptions { versioning?: boolean }`; `createShop(options?: ShopOptions)`; `matchRoute(path, options?)`; `endpoints(options?: ShopOptions): Endpoint[]` (`SHOP_API = endpoints()`); `checkApiTask(task, input, send?, options?)`; `runApiStep(step, send?, options?)`; `ApiLesson.shop?: { versioning?: boolean }`; `<ApiReference options?>`.

- v2 (only with `versioning`): `GET /v2/products` (same parameters as v1) and `GET /v2/products/{id}`; a product's `price` is `{"amount": <paise>, "currency": "INR"}`. Endpoint lines: "lists the products, prices in paise"; "gets one product, its price in paise".
- With `versioning`, `/v1/products` and `/v1/products/{id}` replies carry the three headers in Global Constraints (`Link` names the matching v2 path).
- A path under another version that doesn't exist → "There's no /v2/customers on the shop API." (the "every path starts with a version" hint only for paths with no version).

- [ ] **Step 1: Failing tests:** v2 404s without the option; v2 product 1's price `{ amount: 249900, currency: "INR" }`; v2 list filters and sorts like v1; v1 headers present with the option and absent without; `endpoints({ versioning: true })` includes the v2 lines and `SHOP_API` doesn't; a task on a versioning lesson is checked on versioning shops (a `checkApiTask` test with options); the walkthrough and the task view pass `lesson.shop` (a component test with a lesson whose `shop` is set); Review Focus 4: two `ApiLessonView`s rendered one after the other get the shop each asks for.
- [ ] **Step 2–5:** run (FAIL), implement, run (PASS), commit `feat(api): a shop per lesson; /v2 with deprecation headers`.

### Task 4: The OpenAPI document

**Files:** Create `packages/api/src/openapi.ts`, `packages/api/src/openapi.test.ts`; modify `shop.ts` (route), `reference.ts` (line).

**Interfaces:** Produces `openApiDocument(options?: ShopOptions): object`; route `GET /v1/openapi.json` (does "gets this API's OpenAPI document").

Document: `openapi: "3.2.1"`; `info: { title: "Tintelix Shop API", version: "1.0.0" }`; `servers: [{ url: "/sandbox/api" }]`; a path item per template with one operation per method (`summary` = the line's phrase, capitalised, with a full stop dropped; `description` = its note), QUERY under `query`; list parameters from `LIST_PARAMS` (`in: "query"`, schema with `type`, `enum`, `minimum`, `maximum`); `{id}` paths with an `id` path parameter (`required: true`); request bodies (`NewCustomer`, `CustomerPatch`, `ProductFilter`); responses (`200`/`201`/`204` with schemas, and `default` → `Problem` as `application/problem+json`); `components.schemas`: `Product`, `Customer`, `NewCustomer` (`required: ["name", "email"]`), `CustomerPatch`, `Order`, `OrderItem`, `ProductFilter`, `SalesMonth`, `Problem`, and list wrappers; `components.securitySchemes.bearer` for the report.

- [ ] **Step 1: Failing tests:** every `endpoints()` line is an operation in the document and every operation is a line (Review Focus 5, with and without versioning); `/paths/~1v1~1products/query` exists; `/v1/products`'s `sort` parameter's enum equals `LIST_PARAMS`'s; `NewCustomer.required` is `["name", "email"]`; `GET /v1/openapi.json` returns it as JSON with an ETag.
- [ ] **Step 2–5:** run (FAIL), implement, run (PASS), commit `feat(api): an OpenAPI 3.2.1 document from the same description`.

### Task 5: Lessons 7 and 8

**Files:** Create `content/apis/rest/lesson.ts`, `content/apis/endpoints/lesson.ts`; modify `content/index.ts`.

Lesson 7, "Nouns, a few verbs, no memory" (8 steps): `resources` concept; `same-verbs` request `GET /v1/orders/7` (200); `verbs-in-paths` watch-out `GET /v1/getOrder?id=7` (404, "There's no /v1/getOrder on the shop API."); `links-in-replies` request `GET /v1/orders?limit=2` (200, `/next` "/v1/orders?limit=2&cursor=Mg"); `no-memory` predict: the report with the staff token `###` without it (401; 200 / 401 / 403 → 401); `cacheable` request `GET /v1/products/3` (ETag, `Cache-Control: no-cache`); `uniform` pattern `DELETE /v1/products/3` (405, `Allow: GET, HEAD`); `rest-is-a-style` concept. Tasks: `noun-not-verb` (`GET /v1/customers/5`; starter `GET /v1/getCustomer?id=5`), `token-every-time` (the report twice, both with the token; starter the second without), `follow-next` (`GET /v1/orders?limit=3` `###` `GET /v1/orders?limit=3&cursor=Mw`; starter the first alone).

Lesson 8, "A collection, an item, a nested list" (8 steps): `collection` request `GET /v1/customers` (items 20; App list); `item` request `GET /v1/customers/3`; `nested` request `GET /v1/customers/3/orders` (items 7); `filter-instead` predict `GET /v1/orders?customer_id=3` (items 7; 0 / 7 / 60 → 7); `plural-nouns` watch-out `GET /v1/customer/3` (404); `ids-not-names` request `GET /v1/customers/kabir` (404, "No customer has id kabir."); `not-too-deep` pattern `GET /v1/orders/2` (items in the body); `naming` concept. Tasks: `orders-of-5` (`GET /v1/customers/5/orders`; starter `GET /v1/customers/5`), `filter-orders` (`GET /v1/orders?customer_id=5`; starter the nested path), `order-twelve` (`GET /v1/orders/12`; starter `GET /v1/order/12`).

- [ ] Write both, wire them in, run `pnpm vitest run content/apis` — PASS; commit `feat(apis): lessons 7 and 8, REST, Endpoints and resources`.

### Task 6: Lessons 9 and 10

**Files:** Create `content/apis/parameters/lesson.ts`, `content/apis/pagination/lesson.ts`; modify `content/index.ts`.

Lesson 9, "Which one, and filtered how?" (9 steps): `path-or-query` concept; `path-picks` request `GET /v1/products/13` (Yoga Mat); `query-filters` request `?category=Electronics&max_price=2000` (items 3); `sort` request `?category=Electronics&sort=-price` (Smart Watch first); `out-of-stock` predict `?in_stock=false` (items 1; 0 / 1 / 15 → 1); `typo-ignored` watch-out `?categry=Books` (items 15); `bad-value` request `?sort=cost` (400, the sort message); `spaces` watch-out the unencoded `?q=water bottle` (error "The path ends at the first space"); `encode` pattern `?q=water%20bottle` (items 1). Tasks: `fitness-cheapest-first` (`?category=Fitness&sort=price`; starter `?category=Fitness`), `mumbai-customers` (`/v1/customers?city=Mumbai`; starter `GET /v1/customers/3`), `find-the-lamp` (`?q=table%20lamp`; starter with the bare space), `cheap-books` (`?category=Books&max_price=600`; starter `?category=Books&max_price="600"`, a 400).

Lesson 10, "The next 20, without skipping any" (8 steps): `limit` request `/v1/orders?limit=5` (items 5, `/next`); `follow-next` request page 1 `###` its cursor (first id 6); `offset` request `?limit=5&offset=5` (first id 6, `/next` with offset 10); `newest-first` concept; `offset-repeats` predict newest-first page 1 `###` POST `###` offset 5 (first id 16; 15 / 16 / 21 → 16); `cursor-holds` request the same with page 1's cursor (first id 15); `cursor-and-sort` watch-out that cursor with `sort=name` (400); `loop` pattern `/v1/orders?limit=25` followed to the end (last `next` null, items 10). Tasks: `first-ten` (`/v1/orders?limit=10`), `next-ten` (page 1 `###` its cursor; starter page 1 alone), `newest-three` (`/v1/customers?sort=-id&limit=3`; starter `/v1/customers?limit=3`).

- [ ] Write both, wire them in, run — PASS; commit `feat(apis): lessons 9 and 10, Query and path parameters, Pagination`.

### Task 7: Lessons 11 and 12

**Files:** Create `content/apis/versioning/lesson.ts` (`shop: { versioning: true }`), `content/apis/openapi/lesson.ts`; modify `content/index.ts`.

Lesson 11, "Change the API without breaking apps" (8 steps): `v1-today` request `GET /v1/products/1` (price 2499; `Sunset` header); `breaking-change` concept; `v2` request `GET /v2/products/1` (`/price/amount` 249900); `two-shapes` predict `GET /v2/products/5` (`/price/amount` 49900; free, 499 / 49900 / 4.99 → 49900); `deprecation` request `GET /v1/products/5` (`Deprecation`, `Sunset`, `Link` headers); `v2-not-everything` watch-out `GET /v2/customers/3` (404); `migrate` pattern `GET /v2/products?category=Books` (items 3); `ways-to-version` concept. Tasks: `v2-power-bank` (`GET /v2/products/3`; starter the v1 path), `v2-books` (`GET /v2/products?category=Books&sort=price`; starter v1), `v2-priciest` (`GET /v2/products?sort=-price&limit=3`; starter `GET /v2/products?limit=3`).

Lesson 12, "One file that describes every endpoint" (8 steps): `the-document` request `GET /v1/openapi.json` (`/openapi` "3.2.1", `/info/title`); `paths` request the same (`/paths/~1v1~1customers~1{id}/patch/summary`); `schemas` request the same (`/components/schemas/NewCustomer/required`); `query-operation` predict the same (`/paths/~1v1~1products/query` exists; get / post / query → query; free); `checks-from-the-doc` request `?sort=cost` (400); `required-means-required` watch-out POST with only a name (422); `generate-a-client` pattern the document (`/servers/0/url` "/sandbox/api"); `docs-page` concept. Tasks: `fetch-the-doc` (`GET /v1/openapi.json`; starter `GET /v1/openapi`), `fix-the-sort` (`/v1/products?sort=-price&limit=3`; starter `sort=price_desc`), `uk-customers` (`/v1/customers?country=UK`; starter `?city=UK`).

- [ ] Write both, wire them in, run — PASS; commit `feat(apis): lessons 11 and 12, Versioning, OpenAPI docs`.

### Task 8: Smoke checks

**Files:** Modify `apps/web/e2e/lesson_smoke.py` (`api_module2`; `api_subject` → 12 open).

- [ ] `api_module2` in Chrome through the worker: lesson 10's `cursor-holds` step shows the first card id 15 after the POST; lesson 11's `v1-today` step shows a `Sunset` header and lesson 11 task `v2-power-bank` solves; then lesson 12 (no versioning) gets 404 for `GET /v2/products/3` sent from its editor (Review Focus 4 in the browser); lesson 12's `the-document` step shows "3.2.1"; `/apis` shows "12 open now".
- [ ] Run with the other `api_*` checks — all `ok:`; commit `test(e2e): smoke checks for lessons 7–12`.
