# APIs PR 1: mock shop engine and lesson 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the APIs subject: a mock Tintelix Shop API that real `fetch` calls reach through a Service Worker, a request editor checked against the solution's reply, a guided walkthrough, the 20-lesson listing and lesson 1, "What is an API".

**Architecture:** `packages/api` is pure TypeScript (parser, shop router, checker, step runner) shared by Node tests and the browser. A static worker (`apps/web/public/sandbox-sw.js`) forwards `/sandbox/api/…` requests to the page, whose `ui/api/sandbox.ts` answers them from the shop it was told to use. The page UI mirrors SQL's (walkthrough, task grid) and reuses its generic parts.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5 (jsdom for UI), Next.js 16, React 19, Python Playwright for the smoke check.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md`

## Global Constraints

- No new runtime dependencies; the worker is handwritten JavaScript with no build step.
- The SQL seed's `SHOP_SQL` stays byte for byte the same.
- Lesson ids are `api-<slug>`, `home: "apis"`, pages at `/apis/<slug>`.
- The shop's clock is fixed at 2026-11-01; ids continue from the seed.
- Lists are `{"data": [...], "next": null}`, 20 per page by default (max 100), the cursor opaque in `next`.
- Errors are RFC 9457 problem details: `Content-Type: application/problem+json`, body `{"type":"about:blank","title":<status text>,"status":<code>,"detail":<sentence>}`.
- JSON fields match the SQL column names; money is a JSON number of rupees.
- Hook titles ≤ 40 characters, step titles ≤ 60; walks have 6 to 12 steps, a predict step and a watch-out step.
- Copy: short plain sentences; say what happened and what to do.
- Commits end with the two trailers: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01LhwvoaiBT4Xx86Red1iev1`.

## Review Focus

1. Requests pasted with Windows line endings (`\r\n`) parse exactly like `\n` ones. (Task 2)
2. JSON typed straight under the headers, with no blank line, is a parse error that says to leave a blank line, not a garbled header. (Task 2)
3. A walkthrough step fetched while a task check runs: each reply comes from its own shop, never the other's. (Task 8)
4. Query values written differently but meaning the same (`category=Books`, `category=%42ooks`, `+` for a space) get the same reply. (Task 3)
5. A task naming a request header matches it in any case (`idempotency-key` = `Idempotency-Key`). (Task 5)

---

### Task 1: Shop data shared through `@tintelix/sql/shop`

**Files:**
- Create: `packages/sql/src/shop.ts`, `packages/sql/src/shop.test.ts`
- Modify: `packages/sql/src/seed.ts` (build SQL from `shopData()`), `packages/sql/package.json` (export `"./shop": "./src/shop.ts"`)

**Interfaces:**
- Produces: `shopData(): ShopData` where `ShopData = { customers: CustomerRow[]; products: ProductRow[]; orders: OrderRow[]; orderItems: OrderItemRow[]; staff: StaffRow[] }`; rows carry ids and SQL column names (`signed_up`, `customer_id`, `ordered_at`, `unit_price`, `manager_id`), dates as `YYYY-MM-DD` strings, money as numbers, `city`/`coupon` as `string | null`. Returns new arrays on every call.

- [ ] **Step 1: Record the current seed.** Run `node -e` through Vitest (a scratch test) to write `sha256(SHOP_SQL)` to `/tmp/seed.sha`.
- [ ] **Step 2: Write the failing tests** in `shop.test.ts`:
  - `shopData()` has 20 customers, 15 products, 60 orders, 150 order items, 8 staff.
  - customer 3 is `{ id: 3, name: "Kabir Mehta", email: "kabir.mehta@example.com", city: "Mumbai", country: "India", signed_up: "2025-02-21" }`; customer 8's city is `null`.
  - product 1 is `{ id: 1, name: "Wireless Earbuds", category: "Electronics", price: 2499, stock: 120 }`.
  - customer 3's order ids are `[2, 5, 15, 19, 20, 35, 51]`; order 2 is `{ id: 2, customer_id: 3, ordered_at: "2026-01-14", status: "delivered", total: 7697, coupon: null }` (coupon as the seed has it), and its items' `quantity * unit_price` sum to 7697.
  - two calls return equal data but not the same arrays.
  - `sha256(SHOP_SQL)` equals the recorded hex (pinned in the test, with a comment: the shop is generated once and never changes; a deliberate seed change updates this hash).
- [ ] **Step 3: Run** `pnpm vitest run packages/sql/src/shop.test.ts` — Expected: FAIL, `shop.ts` missing.
- [ ] **Step 4: Implement** `shop.ts` by moving the constants, `mulberry32` and the row generation out of `seed.ts`, drawing from `rand()` in exactly the same order; `seed.ts` then turns `shopData()` into the same `CREATE`/`INSERT` text.
- [ ] **Step 5: Run** the new tests and `pnpm vitest run packages/sql content/sql` — Expected: all pass (the hash proves the text is unchanged).
- [ ] **Step 6: Commit** `refactor(sql): shop rows as data, shared at @tintelix/sql/shop`.

### Task 2: The request parser

**Files:**
- Create: `packages/api/package.json` (`@tintelix/api`, exports `"."`, deps `@tintelix/schema`, `@tintelix/sql`), `packages/api/src/index.ts`, `packages/api/src/http.ts`, `packages/api/src/parse.ts`, `packages/api/src/parse.test.ts`
- Modify: root `package.json` `test:content` (add `packages/api`), `apps/web/package.json` (dep `@tintelix/api`), `apps/web/next.config.ts` (`transpilePackages` += `@tintelix/api`), `content/package.json` (dep `@tintelix/api`); run `pnpm install`.

**Interfaces:**
- Produces (`http.ts`): `interface HttpRequest { method: string; target: string; path: string; query: [string, string][]; headers: [string, string][]; body: string; line: number }` (target = path plus `?query` as written, base stripped; path = pathname without a trailing slash, `/` kept; query decoded with `URLSearchParams`; line = 1-based line of the request line); `interface HttpResponse { status: number; statusText: string; headers: [string, string][]; body: string }`; `header(list: [string, string][], name: string): string | undefined` (case-insensitive).
- Produces (`parse.ts`): `type Parsed = { ok: true; requests: HttpRequest[] } | { ok: false; line: number; message: string }`; `parseRequests(text: string): Parsed`; `MAX_REQUESTS = 20`.

- [ ] **Step 1: Write the failing tests** (`parse.test.ts`), each asserting the exact result:
  - `GET /v1/products` → one request, method `GET`, target `/v1/products`, path `/v1/products`, no headers, body `""`, line 1.
  - `GET /v1/products/3 HTTP/1.1` → target `/v1/products/3`; `HTTP/2` and `HTTP/3` accepted too.
  - `GET https://shop.example/sandbox/api/v1/products?category=Books` and `GET /sandbox/api/v1/products?category=Books` → target `/v1/products?category=Books`, query `[["category","Books"]]`.
  - `/v1/products/` → path `/v1/products`, target kept as written.
  - headers and body: `POST /v1/customers\nContent-Type: application/json\n\n{"name":"Asha"}\n\n` → headers `[["Content-Type","application/json"]]`, body `{"name":"Asha"}` (trailing blank lines trimmed).
  - comments and leading blank lines: `\n# product three\n// still a comment\nGET /v1/products/3` → line 4.
  - `###` separates: two requests, the second's line counted in the whole text; `### again` also separates.
  - CRLF: the headers-and-body example with `\r\n` gives the same result. (Review Focus 1)
  - errors (`ok: false`, line, message contains):
    - `""` and only comments → line 1, "Write a request".
    - `get /v1/products` → "Methods are written in capitals: GET".
    - `GET` alone → "a method, a space and a path".
    - `GET products` → "The path starts with /".
    - `POST /v1/customers\nContent-Type: application/json\n{"name":"Asha"}` → line 3, "isn't a header" and "Leave a blank line before the body". (Review Focus 2)
    - `GET /v1/products\n\n{"a":1}` → "A GET request can't carry a body" and "query string"; same for HEAD.
    - `TRACE /v1/products` → "Browsers won't send TRACE"; same for CONNECT, TRACK.
    - `GET /v1/products\nX-Name: Ásha` → "plain ASCII".
    - 21 requests → "at most 20 requests".
- [ ] **Step 2: Run** `pnpm vitest run packages/api` — Expected: FAIL, module missing.
- [ ] **Step 3: Implement** `parseRequests`: split on `\r?\n`; blocks split at lines matching `/^###/`; per block skip blank and `#`/`//` lines, read the request line `^(\S+) (\S+)(?: HTTP\/(1\.1|2|3))?$`, then header lines `^([!#$%&'*+.^_`|~0-9A-Za-z-]+):\s*(.*)$` until the first blank line, the rest is the body (trailing whitespace trimmed); empty blocks after a `###` are ignored.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): parse requests written as plain HTTP`.

### Task 3: The mock shop and its endpoint list

**Files:**
- Create: `packages/api/src/shop.ts`, `packages/api/src/reference.ts`, `packages/api/src/shop.test.ts`

**Interfaces:**
- Consumes: `shopData()` (Task 1); `HttpRequest`, `HttpResponse`, `header` (Task 2).
- Produces: `interface Shop { handle(req: HttpRequest): HttpResponse }`; `createShop(): Shop`; `matchRoute(path: string): { template: string; methods: string[] } | null`; `STATUS_TEXT: Record<number, string>`; `interface Endpoint { method: string; path: string; does: string }` and `SHOP_API: Endpoint[]` (`does` is a lowercase verb phrase, e.g. "lists the products").

Endpoints in this PR (each also answers HEAD with the GET's status and headers and an empty body):

| Method | Path | Does |
|---|---|---|
| GET | `/v1/products` | lists the products; `?category=` keeps one category |
| GET | `/v1/products/{id}` | gets one product |
| GET | `/v1/customers` | lists the customers |
| GET | `/v1/customers/{id}` | gets one customer |
| GET | `/v1/customers/{id}/orders` | lists one customer's orders |
| GET | `/v1/orders` | lists the orders; `?status=` keeps one status |
| GET | `/v1/orders/{id}` | gets one order and its items |

- [ ] **Step 1: Write the failing tests** (`shop.test.ts`; build requests with `parseRequests`):
  - `GET /v1/products` → 200 `OK`, `Content-Type: application/json`, body parses to 15 items in `data`, first `{ id: 1, name: "Wireless Earbuds", category: "Electronics", price: 2499, stock: 120 }`, `next: null`.
  - `GET /v1/products?category=Books` → 3 items, first "The Pragmatic Coder"; `?category=%42ooks` gives the same body; `GET /v1/customers?x=a+b` answers like `GET /v1/customers`. (Review Focus 4)
  - `GET /v1/customers/3/orders` → 7 items, ids `[2, 5, 15, 19, 20, 35, 51]`.
  - `GET /v1/orders/2` → the order plus `items` (each `{ product_id, quantity, unit_price }`).
  - `GET /v1/orders` → 20 items (ids 1–20), `next: "/v1/orders?cursor=MjA"`; following `next` gives ids 21–40, then 41–60 with `next: null`; `GET /v1/orders?status=placed&limit=1` → 1 item and a `next` that keeps `status=placed&limit=1`.
  - `limit=0`, `limit=101`, `limit=ten` → 400, detail names `limit` and "1 to 100"; `cursor=zzz` → 400, detail "That cursor isn't one the shop gave out."
  - `GET /v1/products/99` → 404 `Not Found`, `Content-Type: application/problem+json`, body `{ type: "about:blank", title: "Not Found", status: 404, detail: "No product has id 99." }`; `GET /v1/products/abc` → detail "No product has id abc."
  - `GET /v1/staff` → 404 detail "There's no /v1/staff on the shop API."; `GET /products` → detail "There's no /products on the shop API. Every path starts with a version, like /v1/products."
  - `POST /v1/products/3` (with a JSON body) → 405 `Method Not Allowed`, `Allow: GET, HEAD`, detail "/v1/products/3 can't take a POST. It allows GET and HEAD."
  - `HEAD /v1/products` → 200, same headers as GET, body `""`.
  - two shops answer identically; `matchRoute("/v1/customers/7/orders")` → `{ template: "/v1/customers/{id}/orders", methods: ["GET", "HEAD"] }`; `matchRoute("/v1/staff")` → null.
  - every `SHOP_API` entry's path matches a route that allows its method, and every route template appears in `SHOP_API`.
- [ ] **Step 2: Run** `pnpm vitest run packages/api/src/shop.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** a route table (template, regex, handlers by method); JSON bodies with `JSON.stringify(value)` (no indent); cursor = base64url of the last id; `next` rebuilt from the request's other query pairs plus `cursor`, `limit` kept only when given.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): the Tintelix Shop API, read endpoints and problem details`.

### Task 4: Lesson schema for APIs

**Files:**
- Create: `packages/schema/src/api.ts`, `packages/schema/src/api.test.ts`
- Modify: `packages/schema/src/index.ts` (export `ApiLesson`, `ApiStep`, `ApiTask`, `ApiStepTag`, `JsonCheck`)

**Interfaces:**
- Consumes: `AppView` from `./sql`.
- Produces:
  - `ApiTask = { id; prompt; starter; hint; solution; sends?: string[]; headers?: string[]; verify?: string }` (`sends`: request headers the learner's request must carry; `headers`: reply headers compared with the solution's; `verify`: a request sent to both shops afterwards).
  - `ApiStepTag = "concept" | "request" | "predict" | "watch-out" | "pattern"`.
  - `JsonCheck = { pointer: string (RFC 6901, "" or starting "/"); equals?: unknown; exists?: boolean }`.
  - `ApiStep = { id; tag; title; body; request?: string; hl?: number[]; expect?: { status?: number; items?: number; json?: JsonCheck[]; error?: string }; predict?: { ask; options (2–4); answer; of: "status" | "items" | "free"; why }; app?: AppView | null; summary }`.
  - `ApiLesson = { id (/^api-[a-z0-9-]+$/); home: "apis"; slug; topic; title (≤40); promise; minutes; level; syntax: { code; notes }; mistake; tasks (3–5); buildsOn; cheatsheet (≥1); walk; app?: AppView }`.

- [ ] **Step 1: Write the failing tests** (`api.test.ts`): a valid 6-step lesson parses; each walk rule fails with its message:
  - "a walk has 6 to 12 steps"; "a walk starts with a concept or request step"; "a walk needs a predict step"; "a walk needs a watch-out step"; "step id x is used twice";
  - "step x: a concept step has no request"; "step x: a request step needs request" (any non-concept tag); "step x: a step with a request needs expect.status or expect.error";
  - "step x: a predict step needs predict"; "step x: the answer must be one of the options"; "step x: keep the title to 60 characters".
- [ ] **Step 2: Run** `pnpm vitest run packages/schema/src/api.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** with a `superRefine` like `SqlLesson`'s.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(schema): API lessons, steps and tasks`.

### Task 5: The checker

**Files:**
- Create: `packages/api/src/diff.ts`, `packages/api/src/check.ts`, `packages/api/src/check.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `type Send = (shop: Shop, req: HttpRequest) => Promise<HttpResponse>`; `direct: Send` (calls `shop.handle`).
  - `interface Exchange { request: HttpRequest; response: HttpResponse }`; `sendAll(shop: Shop, requests: HttpRequest[], send?: Send): Promise<Exchange[]>` (in order, one at a time).
  - `interface DiffLine { op: " " | "-" | "+"; text: string }`; `bodyDiff(want: string, got: string): DiffLine[]` (pretty-prints JSON with 2 spaces when both parse, else raw lines; LCS line diff; hunks with 2 lines of context, gaps as `{ op: " ", text: "…" }`; at most 40 lines).
  - `type ApiFeedback = { ok: true } | { ok: false; kind: "parse" | "method" | "path" | "header" | "status" | "reply-header" | "body" | "after"; message: string; diff?: DiffLine[] }`.
  - `interface ApiChecked { feedback: ApiFeedback; exchanges: Exchange[] }`; `checkApiTask(task: ApiTask, input: string, send?: Send): Promise<ApiChecked>`.
  - `compareHeaders(names: string[], want: HttpResponse, got: HttpResponse): string | null`.

Behaviour: the learner's requests go to a fresh shop through `send`; the solution's to another fresh shop directly; the last exchanges are compared, first problem wins.

- [ ] **Step 1: Write the failing tests** (`check.test.ts`, with small inline tasks), asserting kind and message text:
  - the solution itself → `{ ok: true }`, `exchanges.length === 1`.
  - `get /v1/products/5` → kind `parse`, message starts "Line 1: Methods are written in capitals".
  - task solution `GET /v1/customers/2/orders`, input `GET /v1/products/2` → kind `path`, message "Your request went to GET /v1/products/{id}, which gets one product. This task needs the endpoint that lists one customer's orders."
  - input `GET /v1/staff` → kind `path`, message "The shop answered 404: There's no /v1/staff on the shop API. Its endpoints are listed under Shop API."
  - solution `GET /v1/products/5`, input `HEAD /v1/products/5` → kind `method`, message "This task needs a GET; your request sent HEAD."
  - task with `sends: ["Idempotency-Key"]`, solution carrying `Idempotency-Key: a1`: input without it → kind `header`, message "Your request has no Idempotency-Key header."; input with `idempotency-key: a1` → ok. (Review Focus 5)
  - solution `GET /v1/products/5`, input `GET /v1/products/99` → kind `status`, message "The shop answered 404 Not Found; the task's request gets 200 OK. It said: No product has id 99."
  - when the solution sends a header the learner's request lacks and the statuses differ, the status message ends "Your request has no X-Test header, and the task's request sends one." (test with a solution adding a harmless header and a learner request on a missing id).
  - `compareHeaders(["Location"], want, got)`: different values → "The reply's Location header is /b; it should be /a."; missing → "The reply has no Location header; it should be /a."; equal (any name case) → null. (PR 1's read endpoints can't yet produce two replies that differ only in a header, so the helper is tested directly; `checkApiTask` calls it for `task.headers` between the status and the body.)
  - solution `GET /v1/products/5`, input `GET /v1/products/4` → kind `body`, message "The reply isn't the one the task wants: lines marked − should come back, lines marked + came back instead.", diff contains `{ op: "-", text: '  "id": 5,' }` and `{ op: "+", text: '  "id": 4,' }`.
  - two requests separated by `###`: the last is compared, `exchanges.length === 2`.
  - task with `verify: "GET /v1/products/5"`: verify runs on both shops; with identical shops → ok.
  - `send` is used for the learner's requests only (a spy counts one call per learner request).
  - `bodyDiff` of two equal 100-line bodies differing on one line returns ≤ 5 lines plus `…` markers.
- [ ] **Step 2: Run** `pnpm vitest run packages/api/src/check.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; route templates via `matchRoute`; endpoint phrases from `SHOP_API`; 404 detail read from the problem body.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): check a task's request against the solution's reply`.

### Task 6: Step runner and reply helpers

**Files:**
- Create: `packages/api/src/walk.ts`, `packages/api/src/walk.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces:
  - `type ApiStepRun = { kind: "none" } | { kind: "parse"; line: number; message: string } | { kind: "sent"; exchanges: Exchange[] }`; `runApiStep(step: ApiStep, send?: Send): Promise<ApiStepRun>` (fresh shop per call).
  - `jsonAt(body: string, pointer: string): { found: boolean; value?: unknown }` (RFC 6901, `~0`/`~1`).
  - `appRows(body: string): { columns: string[]; rows: unknown[][] } | null` (items = `data` array, else the object itself; columns in first-seen key order; nested values as `JSON.stringify`; null for non-JSON or a JSON array/scalar at the top).
  - `itemCount(body: string): number | null` (length of `data`, null without one).
  - `formatRequest(req: HttpRequest, host?: string): string` (`METHOD /sandbox/api<target> HTTP/1.1`, then `Host: <host>` when given, the headers, a blank line and the body when there is one).
- [ ] **Step 1: Write the failing tests**: a concept step → `{ kind: "none" }`; a step with `get /x` → `{ kind: "parse", line: 1 }`; a two-request step → two exchanges; each call starts from a fresh shop (counts equal across calls); `jsonAt` on `/data/0/name`, `/a~1b`, missing paths, `""`; `appRows` on a list, an object, a problem body (an object: allowed), `[1,2]` → null, `"x"` → null; `itemCount`; `formatRequest` with and without host and body.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): run a walkthrough step; read replies for the panels`.

### Task 7: The APIs listing and lesson 1, with content checks

**Files:**
- Create: `content/apis/subject.ts`, `content/apis/what-is-an-api/lesson.ts`, `content/apis/apis.content.test.ts`
- Modify: `content/subjects.ts` (use `apis`), `content/index.ts` (`apiLessons`, `getApiLesson(slug)`, `lessonFacts` for `apis` with `unit: "task"`, `lessonSummaries.available` includes API lessons)

**Interfaces:**
- Consumes: `ApiLesson` (Task 4), `runApiStep`, `checkApiTask`, `jsonAt`, `appRows`, `itemCount`, `parseRequests` (Tasks 2–6).
- Produces: `apiLessons: ApiLesson[]`, `getApiLesson(slug: string): ApiLesson | undefined`.

The listing (modules, slugs, topics, hook titles, builds-on by slug; `SD` = a System Design lesson id):

| # | Module | slug | Topic | Hook title | Builds on |
|---|---|---|---|---|---|
| 1 | HTTP basics | what-is-an-api | What is an API | Ask the shop, not its database | — |
| 2 | HTTP basics | request-and-response | Request and response | One request, one reply | 1 |
| 3 | HTTP basics | http-methods | HTTP methods | Read, create, replace, change, remove | 2 |
| 4 | HTTP basics | status-codes | Status codes | What the three digits tell you | 2 |
| 5 | HTTP basics | headers | Headers | The notes that ride with every message | 2 |
| 6 | HTTP basics | json | JSON | Objects that travel as text | 2 |
| 7 | Designing REST APIs | rest | REST | Nouns, a few verbs, no memory | 3, 4 |
| 8 | Designing REST APIs | endpoints | Endpoints and resources | A collection, an item, a nested list | 7 |
| 9 | Designing REST APIs | parameters | Query and path parameters | Which one, and filtered how? | 8 |
| 10 | Designing REST APIs | pagination | Pagination | The next 20, without skipping any | 9 |
| 11 | Designing REST APIs | versioning | Versioning | Change the API without breaking apps | 8 |
| 12 | Designing REST APIs | openapi | OpenAPI docs | One file that describes every endpoint | 6, 8 |
| 13 | Security | api-keys | API keys | Which app is calling? | 5 |
| 14 | Security | oauth-jwt | OAuth 2.0 and JWT | Let the app act for the user | 13 |
| 15 | Security | cors | CORS | Why the browser hid the reply | 5 |
| 16 | Reliability | rate-limiting | Rate limiting | Slow down: 429 and Retry-After | 4, 13, SD `rate-limiting` |
| 17 | Reliability | idempotency | Idempotency | Retry the payment, charge once | 3, SD `idempotency` |
| 18 | Beyond REST | graphql | GraphQL | Ask for exactly the fields you need | 7 |
| 19 | Beyond REST | grpc | gRPC | A contract that writes the code | 7 |
| 20 | Beyond REST | webhooks | Webhooks | Don't call us, we'll call you | 3, 5 |

Summaries follow the HLD's "what the animation shows", told with the shop.

Lesson 1 walk (8 steps; App default: cards, `shop.tintelix.app/products`, "All products", fields title `name`, meta `category`, amount `price`):

| id | tag | request | expect |
|---|---|---|---|
| ask-the-api | concept | — | — (panel: the endpoint list) |
| products | request | `GET /v1/products` | status 200, items 15, `/data/0/name` = "Wireless Earbuds" |
| one-product | request | `GET /v1/products/3` | status 200, `/name` = "Power Bank", `/price` = 1299; App form "Product 3" |
| kabirs-orders | predict | `GET /v1/customers/3/orders` | status 200, items 7; predict of `items`, options 0 / 7 / 60, answer 7; App list "Your orders" (title `ordered_at`, meta `status`, amount `total`) |
| not-there | watch-out | `GET /v1/products/99` | status 404, `/detail` = "No product has id 99." |
| not-offered | request | `GET /v1/staff` | status 404, `/detail` = "There's no /v1/staff on the shop API." (the database has staff; the API doesn't offer them) |
| books | pattern | `GET /v1/products?category=Books` | status 200, items 3, `/data/0/name` = "The Pragmatic Coder"; App cards "Books" |
| the-contract | concept | — | — (the list is the contract the app is written against) |

Lesson 1 tasks: `product-five` (`GET /v1/products/5`, starter `GET /v1/products/1`), `customer-two` (`GET /v1/customers/2`, starter `GET /v1/products/2`), `diyas-orders` (`GET /v1/customers/2/orders`, starter `GET /v1/customers/2`), `fitness` (`GET /v1/products?category=Fitness`, starter `GET /v1/products`).

- [ ] **Step 1: Write the failing content tests** (`apis.content.test.ts`):
  - the subject lists 20 lessons in the five modules above, in order, every hook title 1–40 characters, `available` only for written lessons, and lesson 1 first with its title.
  - builds-on: an `api-` id comes earlier in the listing; any other id is a System Design lesson that exists.
  - `getApiLesson("what-is-an-api")?.id === "api-what-is-an-api"`; `lessonFacts("apis", "what-is-an-api")` → `{ unit: "task", steps: 4 }`.
  - per lesson: `ApiLesson.safeParse` has no issues; slug/topic/title/buildsOn match the listing.
  - per walk step (via `runApiStep`, under 500 ms of CPU like SQL's check): concept → `none`; `expect.error` → a parse result containing it; otherwise the last reply's status equals `expect.status`, `itemCount` equals `expect.items`, every `json` check holds (`equals` deep-equal, `exists` as stated); predict `of: "status"` / `"items"` → the right option is that number as text; the App view's fields are columns of `appRows` for 2xx replies.
  - per task: the starter parses; the starter doesn't pass; the solution passes with `{ ok: true }`; no walk step's request passes it.
- [ ] **Step 2: Run** `pnpm vitest run content/apis content/content.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `subject.ts`, the lesson, and the `index.ts` wiring.
- [ ] **Step 4: Run** `pnpm test:content` — Expected: PASS (all subjects).
- [ ] **Step 5: Commit** `feat(apis): the 20-lesson listing and lesson 1, What is an API`.

### Task 8: The worker and the page's sandbox

**Files:**
- Create: `apps/web/public/sandbox-sw.js`, `apps/web/ui/api/sandbox.ts`, `apps/web/ui/api/sandbox.test.ts`, `apps/web/ui/api/sandbox-sw.test.ts`
- Modify: `eslint.config.mjs` if the worker needs service-worker globals.

**Interfaces:**
- Consumes: `Shop`, `Send`, `HttpRequest`, `HttpResponse`, `createShop`.
- Produces:
  - Worker message: `{ type: "tintelix-api"; method: string; url: string; headers: [string, string][]; body: string }` posted with one `MessagePort`; the page replies with an `HttpResponse`.
  - `fetchInit(req: HttpRequest): { url: string; init: RequestInit }` (url `/sandbox/api` + target; body as `Uint8Array` when non-empty, none otherwise).
  - `requestFromMessage(m: SandboxMessage): HttpRequest`.
  - `interface Sandbox { send: Send; live: boolean; dispose(): void }`; `openSandbox(opts?: { container?: ServiceWorkerContainer; fetchFn?: typeof fetch; timeoutMs?: number }): Promise<Sandbox>` (registers `/sandbox-sw.js` with scope `/`; `live` is true once a controller exists within `timeoutMs`, default 3000; otherwise sends call `shop.handle` directly).

- [ ] **Step 1: Write the failing tests.**
  - `sandbox-sw.test.ts` evaluates the worker source with a fake `self` (captured listeners, `clients.get`, `skipWaiting`, `clients.claim`):
    - a fetch to `/sandbox/api/v1/products` from client `c1` posts the message above and responds with the reply's status, status text, headers and body;
    - a fetch to `/sql/select` or another origin doesn't call `respondWith`;
    - `HEAD`, 204 and 304 replies get a null body;
    - no client (empty `clientId`) → 503 `application/problem+json` with a detail about opening an API lesson; no reply within the timeout → 504;
    - `install` calls `addRoutes` with the `/sandbox/api/*` route first when `addRoutes` exists, and doesn't fail when it's missing.
  - `sandbox.test.ts`:
    - `fetchInit` for GET (no body) and POST (Uint8Array of the body, headers passed through, method kept);
    - `requestFromMessage` strips `/sandbox/api` and decodes the query;
    - without a container: `live: false`, `send` answers from the shop;
    - with a fake container whose controller appears and a fake fetch that dispatches the worker message to the registered listener: `live: true`, `send` returns the shop's reply with header case kept;
    - a container that never gets a controller → `live: false` after `timeoutMs`;
    - two `send`s to different shops started together each get their own shop's reply (one shop has an extra customer from a seeded difference, e.g. a shop whose `handle` is wrapped). (Review Focus 3)
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/api` — Expected: FAIL.
- [ ] **Step 3: Implement** the worker (install → `skipWaiting` and `addRoutes` when present; activate → `clients.claim()`; fetch → forward with a `MessageChannel`, 5 s timeout) and `sandbox.ts` (one listener on the container, `startMessages()`, a promise queue so sends run one at a time, the reply taken from the shop's own answer).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): real fetch calls to the mock shop through a service worker`.

### Task 9: Walkthrough and exchange views

**Files:**
- Create: `apps/web/ui/api/ExchangeView.tsx`, `apps/web/ui/api/ApiReference.tsx`, `apps/web/ui/api/ApiWalkthrough.tsx`, `apps/web/ui/api/api.css`, `apps/web/ui/api/ExchangeView.test.tsx`, `apps/web/ui/api/ApiWalkthrough.test.tsx`
- Modify: `apps/web/ui/sql/StepPredict.tsx` (prop typed as `{ ask; options; answer; why }` so API steps use it)

**Interfaces:**
- Consumes: `ApiLesson`, `ApiStep`; `runApiStep`, `appRows`, `formatRequest`, `SHOP_API`; `Sandbox`; SQL's `AppScreen`, `Md`, `StepPredict`.
- Produces: `<ExchangeView exchange={Exchange} host?={string} part="request" | "response" />`; `<ApiReference />` (the `SHOP_API` table); `<ApiWalkthrough lesson={ApiLesson} send={Send | null} />`.

Behaviour: same frame as SQL's walkthrough (count, tag, title, body, the request text with `hl`, prediction, dots, Back/Next, arrow keys inside the walkthrough, "Skip to tasks", "Describe this step", `?step=` links). Panels Request / Response / App; tabs below 960 px with Response first for steps with a request; concept steps show one panel, "Shop API", with `<ApiReference />`. A step with several exchanges shows each, all but the last folded in `<details>`. A prediction covers Response and App. The App panel uses `appRows` of the last 2xx reply; otherwise "The request failed, so the page has nothing to show." Response shows the status line with class `st-2`…`st-5` by family, the headers, and the body pretty-printed when it's JSON. Request shows `formatRequest` with `window.location.host` and the note "Open your browser's Network tab to see it there too."

- [ ] **Step 1: Write the failing tests**: ExchangeView renders `200 OK` with class `st-2`, a header row, a pretty-printed body line `  "name": "Power Bank",`; a 404 gets `st-4`. ApiWalkthrough with `send = direct`: step 1 shows the Shop API table with `/v1/customers/{id}/orders`; Next → step 2 shows "200 OK" and 12 `.app-card` plus "and 3 more"; step 4's Response is covered until "7" is picked, then the verdict says "Right."; step 5 shows "No product has id 99."; arrow-right moves a step; a `?step=books` link opens step 7.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/api` — Expected: FAIL.
- [ ] **Step 3: Implement**, reusing the `walk-*` classes from `sql.css`; `api.css` holds only the exchange styles.
- [ ] **Step 4: Run** — Expected: PASS, and `pnpm vitest run apps/web/ui/sql` still passes.
- [ ] **Step 5: Commit** `feat(web): the API walkthrough and exchange views`.

### Task 10: Task view, lesson page and cheatsheet

**Files:**
- Create: `apps/web/ui/api/ApiLessonView.tsx`, `apps/web/ui/api/ApiFeedbackCard.tsx`, `apps/web/ui/api/ApiLessonView.test.tsx`
- Modify: `apps/web/ui/sql/QueryEditor.tsx` (prop `lang?: "sql" | "http"`, default `"sql"`; `"http"` loads no language and labels itself "HTTP request. Ctrl or Command plus Enter sends it."), `apps/web/app/[subject]/[slug]/page.tsx` (static params, `apis` lessons render `ApiLessonView`, `api.css` import), `apps/web/app/[subject]/[slug]/cheatsheet/page.tsx` (API lessons use the SQL cheatsheet layout, its prop typed as `{ slug; title; topic; promise; syntax; cheatsheet; mistake }`)

**Interfaces:**
- Consumes: Tasks 5–9; `getStore()` for progress (`api-tasks:<lesson id>` pref, `saveStep`).
- Produces: `<ApiLessonView slug={string} open?={() => Promise<Sandbox>} />` (`open` defaults to `openSandbox`).

Behaviour: SQL's grid: left — syntax card, tasks with solved ticks, common mistake; middle — "Task n of N", prompt, Hint and Show solution (enabled after one send), the editor (`lang="http"`), Send and "Reset to the starter", status line, and, when `live` is false, the note "Requests are answered inside this page, so they won't show in the Network tab. Reload the page to fix that."; right — `ApiFeedbackCard`, "Response" (the learner's exchanges, earlier folded), the "Shop API" card. Feedback titles: parse "Not a request yet", method "Check the method", path "Check the path", header "A header is missing", status "Check the status", reply-header "Check the reply's headers", body "Check the body", after "Check what changed"; a diff renders as lines with `−`/`+` marks and the labels "Should come back" / "Came back".

- [ ] **Step 1: Write the failing tests** (`ApiLessonView.test.tsx`, `open` resolving to a sandbox with `send: direct`, `live: true`): the walkthrough heading and "Task 1 of 4" render; sending the starter shows "Check the body" with a diff; putting the solution in the editor (Show solution → "Put it in the editor") and sending shows "Task solved" and ticks task 1; a sandbox with `live: false` shows the Network tab note; a parse error shows "Not a request yet". The lesson page test (or an existing route test pattern) renders `/apis/what-is-an-api`'s title.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/api` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm check` — Expected: typecheck, lint and every test pass.
- [ ] **Step 5: Commit** `feat(web): API lesson page, tasks and cheatsheet`.

### Task 11: Smoke checks in a real browser

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `api_subject` and `api_walkthrough`, `api_tasks` to `main`'s list)

- [ ] **Step 1: Write the checks:**
  - `api_subject`: `/apis` lists 20 lessons in 5 modules with 1 open; lesson 1 links to `/apis/what-is-an-api`.
  - `api_walkthrough`: on `/apis/what-is-an-api`, `navigator.serviceWorker.controller` is set within 10 s; going to step 2 makes a network request to `/sandbox/api/v1/products` (seen with `page.on("request")`) whose response status is 200; Response shows "200 OK"; 12 `.app-card`; the predict step covers Response until "7" is picked; step 5 shows "404 Not Found".
  - `api_tasks`: sending the starter shows "Check the body"; the solution shows "Task solved"; the cheatsheet link opens `/apis/what-is-an-api/cheatsheet` with the syntax card; then `/sql/select` still loads and runs its first query (the worker doesn't get in the way).
- [ ] **Step 2: Run** the dev server and the three checks plus `sql_walkthrough` — Expected: all `ok:`.
- [ ] **Step 3: Commit** `test(e2e): APIs smoke checks`.
