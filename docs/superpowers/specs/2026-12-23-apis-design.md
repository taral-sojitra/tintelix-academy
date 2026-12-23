# APIs subject: design

The approved plan lives in two Claude Docs: the HLD's "APIs: 20 lessons in 5 modules" and the LLD's note on the mock API ("a Service Worker on the path /sandbox/api/ … the checker reports, in order: the request failed to parse, wrong method or path, the wrong status, a missing header, or a body check that failed, shown as a diff"). Taral approved the shape below on 23 December 2026. This note pins what the code follows and the calls made when the build started.

## Intent

Teach APIs the way SQL is now taught: people learn by sending real HTTP requests, and every claim in a lesson matches what the mock actually returns. Each of the 20 lessons opens with a guided walkthrough (6 to 12 steps), then 3 to 5 tasks checked in the browser. No server, no account: the Tintelix Shop's API runs inside the page, and requests go through the browser's real `fetch`, so they show in the Network tab.

## Goals, non-goals, anti-goals

- **Goals.** Real requests and real replies; feedback that names the first problem; the same shop data as SQL (Kabir Mehta's 7 orders turn up again at `/v1/customers/3/orders`); results never typed by hand, checked by content tests.
- **Non-goals.** A real backend, real sign-in, or real cross-origin traffic. gRPC, CORS and the sign-in half of OAuth can't run fully live in a browser: those walkthroughs show the real exchange as recorded data, and their tasks cover what a browser can do (the right headers, reading a `.proto`, a preflight's answer from the mock).
- **Anti-goals.** A lesson whose text says one status and the mock returns another. A checker so strict that an equivalent request fails, or so loose that a wrong one passes. Anything that slows the rest of the site.

## Approaches considered

1. **Service Worker forwards to the page (chosen).** A small static worker at `/sandbox-sw.js` catches `fetch` calls to `/sandbox/api/…` and posts each one to the page that sent it; the page's mock shop answers and the worker returns the reply. Real requests in devtools, state held by the page (a fresh shop per task is trivial), and no bundling step for the worker.
2. **The whole mock inside the Service Worker** (the LLD's literal reading). Needs a bundler for the worker and messages to reset or configure its state per task and per lesson. More moving parts for the same result.
3. **No worker; call the mock as a function.** Simplest, but nothing shows in the Network tab, which is half the point of "real requests". Kept only as the fallback when the page isn't controlled by the worker (a hard reload skips workers).

## The design

### Request text

Learners write the request as it travels, in the `.http` file style:

```
POST /v1/customers
Content-Type: application/json

{"name": "Asha Rao", "email": "asha@example.com"}
```

- First line `METHOD path`, optionally followed by `HTTP/1.1`, `HTTP/2` or `HTTP/3`. Methods are capitals (`get` is a parse error that says so). The path is relative to the shop API; a full URL or a leading `/sandbox/api` is accepted and stripped.
- Then `Name: value` headers, a blank line, and the body. Lines starting with `#` or `//` before the body are comments. A line starting with `###` starts the next request; requests are sent in order.
- Parse errors are things a browser can't send, said plainly: lowercase method, a header line without a colon, a body on GET or HEAD ("browsers can't send one: put the values in the query string, or use QUERY"), CONNECT/TRACE/TRACK, non-ASCII header values.

### The mock shop (`packages/api`)

- Pure TypeScript, no DOM, so Node tests and the browser run the same code. `createShop(options)` gives a fresh, deterministic shop: the SQL seed's customers, products, orders and order items, a fixed clock (2026-11-01), ids continuing from the seed.
- JSON fields match the SQL column names (`signed_up`, `customer_id`); money is a JSON number of rupees (all seed prices are whole rupees). Lists come as `{"data": [...], "next": null}`, 20 per page by default, with an opaque cursor in `next`.
- Errors are RFC 9457 problem details (`application/problem+json`: `type`, `title`, `status`, `detail`). Unknown paths get 404 naming the path; a known path with the wrong method gets 405 with `Allow`.
- The shop reads only the headers a lesson teaches, so headers the browser adds (`Accept: */*`) never change a reply.
- Per-lesson switches arrive with their lessons: rate limits (429 with `Retry-After`), idempotency keys kept for 24 hours, `/v1` and `/v2` side by side with a `Sunset` header, API keys, and ETags (`304` with no body).
- `SHOP_API` lists every endpoint with a one-line "what it does"; a test keeps it and the router in step.

### Transport (`apps/web/ui/api/sandbox.ts`)

- The lesson page registers `/sandbox-sw.js` with scope `/` and waits briefly for it to take control. Scope `/` because a page reached by client-side navigation keeps the scope of the page it was first loaded at.
- The worker answers only `/sandbox/api/…`. Where the browser supports static routes, every other path is routed straight to the network, so the rest of the site doesn't wait on the worker.
- Requests are sent one at a time. The page sends bodies as bytes, so the browser adds no `Content-Type` of its own. The reply shown is the one the shop produced, so headers keep their case.
- When the page isn't controlled (a hard reload), the same shop answers in-page and a note says the requests won't show in the Network tab until a normal reload.

### Walkthrough

Each step sends its request(s) to a fresh shop and shows three panels: **Request** (the message as written, and the real URL it went to), **Response** (status line, headers, pretty-printed body) and **App** (what a shop page does with it, using SQL's App screen on the response's `data` items or object). A step with several requests shows every exchange, earlier ones folded. Concept steps show the shop's endpoint list instead. A prediction covers Response and App until answered. Tags: concept, request, predict, watch-out, pattern.

### Tasks and the checker

The learner's request goes to one fresh shop and the solution's to another. The checker reports the first problem, in this order:

1. **Doesn't read as HTTP**, with the line and why.
2. **Method or path.** Paths are compared as routes (`/v1/products/{id}`), so a different id is judged by the reply, not called a wrong path. An unknown path quotes the shop's 404. A different endpoint is described by what it does, without giving the path away.
3. **A missing request header** the task names (`sends`), such as `Idempotency-Key`, whose absence may not change the first reply.
4. **Status**: the one received and the one expected, with the problem's `detail`. If the solution sends a header the learner didn't, the message names it.
5. **A response header** the task names, compared with the solution's.
6. **Body**: JSON compared deeply, shown as a line diff of the pretty-printed bodies ("Should come back" / "Came back").
7. **What changed**: the task's `verify` request, sent to both shops afterwards, must get the same reply.

### Content checks

Every step runs in Node and must match its `expect` (status, number of `data` items, JSON values at pointers, or the parse error). Every starter parses and doesn't pass; every solution passes; no walkthrough request passes a task; App fields exist in the reply.

## Build order

Six pull requests: (1) the engine, transport, walkthrough and task UI, the 20-lesson listing and lesson 1; then one per module: HTTP basics (2–6), Designing REST APIs (7–12), Security (13–15), Reliability (16–17), Beyond REST (18–20). Each lands with its content checks green and gets the same review and fix pass as the SQL modules.

## Calls made at the start of the build

- **Lesson 1 uses the shop, not a weather service.** The HLD's animation note describes a weather app; the tasks run against the shop mock, so the walkthrough tells the same story with the shop's app. Cost if wrong: one lesson's opening example.
- **Tasks compare with the solution's reply** rather than listing expected values (the LLD's `expect: { status, headers, body }`), the way SQL tasks compare with the solution's rows. Less to write by hand, and a lesson can't drift from the mock. Cost if wrong: a task needing a check the solution can't express gets an `expect` field later.
- **Request-side problems come before the status.** A missing `Idempotency-Key` leaves the first reply unchanged, so it's reported as its own step (3) before the status (4). The LLD lists status first.
- **Shop data is shared, not copied.** The seed's row generation moves to `@tintelix/sql/shop` (pure, no Postgres), which the SQL seed and the API shop both read; the SQL seed's text stays byte for byte the same.
- **Ids are `api-<slug>`**, as the LLD's example `api-idempotency` shows; pages live at `/apis/<slug>`.
- **Features arrive with the first lesson that uses them**, as in SQL: PR 1's shop has the read endpoints and the error shapes; POST, PUT, PATCH, DELETE and QUERY arrive with lesson 3.
