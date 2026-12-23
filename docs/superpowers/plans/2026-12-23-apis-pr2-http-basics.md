# APIs PR 2: HTTP basics (lessons 2–6) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 2–6 of the APIs subject (Request and response, HTTP methods, Status codes, Headers, JSON), with the shop features they need: writes to customers, QUERY, ETags and 304, a staff-only report behind a token, content negotiation, and JSON errors that say where.

**Architecture:** Everything new in the shop stays in `packages/api` (pure TypeScript, same code in Node and the page). A small strict JSON reader gives positions without relying on the JS engine's error text, so Chrome, Firefox and Node agree. Lessons are data in `content/apis/<slug>/lesson.ts`, checked by the existing content tests plus reply-header claims.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md` (and PR 1's plan for the engine).

## Global Constraints

- Everything in PR 1's Global Constraints still holds.
- The shop's clock stays 2026-11-01: a new customer's `signed_up` is `"2026-11-01"`; new ids continue from 21.
- Problem details for every error; validation errors (422) add `errors: [{ "field", "message" }]`.
- The shop reads only the headers a lesson teaches: `Content-Type`, `Accept`, `Authorization`, `If-None-Match`.
- No JS engine error text reaches a learner: JSON errors come from the shop's own reader.
- Demo tokens: `staff-token` (Neha Kapoor, staff) and `kabir-token` (Kabir Mehta, customer 3).
- Deferred PR 1 minors this module touches are fixed here: M-1, M-8, M-9, M-10, M-11. The rest stay deferred.
- The PR targets `main` and is built on PR 1's branch (#152 not merged yet), so merging either order lands both.

## Review Focus

1. A body that's valid JSON but not an object (`[]`, `"x"`, `12`) gets a 422 that says an object is expected, never a crash. (Task 3)
2. `Content-Type: application/json; charset=utf-8` and `APPLICATION/JSON` are accepted like `application/json`. (Task 3)
3. `If-None-Match` with a weak tag (`W/"…"`), a list of tags, or `*` gets 304 when one matches. (Task 4)
4. `Accept: */*`, `application/*` and a list with JSON in it are fine; only lists without JSON get 406. (Task 3)
5. Emails compare without regard to case for the 409, and PUT/PATCH may keep a customer's own email. (Task 3)

---

### Task 1: Parser — headers browsers set themselves, and the version message

**Files:** Modify `packages/api/src/parse.ts`, `packages/api/src/parse.test.ts`.

- [ ] **Step 1: Failing tests:**
  - `GET /v1/products\nHost: shop.example` → line 2, message "Browsers set Host themselves, so they won't send yours: leave it out."; the same for `Content-Length`, `Cookie`, `Origin`, `Connection`, `Sec-Fetch-Mode` and `Proxy-Authorization`, any case.
  - `GET /v1/products/5 HTTP/1.0` and `… http/1.1` → "Use HTTP/1.1, HTTP/2 or HTTP/3 after the path, or leave the version off."
- [ ] **Step 2: Run** `pnpm vitest run packages/api/src/parse.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** The Fetch standard's forbidden request-header names, plus names starting `proxy-` or `sec-`.
- [ ] **Step 4: Run** — Expected: PASS. **Step 5: Commit** `feat(api): refuse headers browsers set themselves; name the HTTP versions`.

### Task 2: A JSON reader that says where

**Files:** Create `packages/api/src/json.ts`, `packages/api/src/json.test.ts`.

**Interfaces:** Produces `readJson(text: string): { ok: true; value: unknown } | { ok: false; line: number; column: number; message: string }` (RFC 8259; 1-based line and column; message lowercase, no full stop).

- [ ] **Step 1: Failing tests**, exact results:
  - valid: objects, arrays, nesting, escapes (`"\"x\""`, `"\u00e9"`), numbers (`-1.5e3`), literals; value equals `JSON.parse`.
  - `{"name": "Asha Rao, "email": "a@b.c"}` → line 1, column 21, "expected a comma or } but found e".
  - `{"a": 1,}` → "a trailing comma isn't allowed in JSON"; `[1,]` the same.
  - `{'a': 1}` → column 2, "single quotes aren't JSON: use double quotes".
  - `{a: 1}` → "property names need double quotes, like \"name\"".
  - `{"a": True}` → "expected a value: true, false and null are written in lowercase".
  - `{"a": }` → "expected a value".
  - `{"a": 01}` and `{"a": .5}` → "this isn't a JSON number".
  - `"line\nbreak"` (a real newline inside) → "a string can't run onto the next line: write \\n for a line break".
  - `{"a": 1} x` → "unexpected text after the JSON value".
  - `{"a": 1` → line/column of the end, "the body ends too soon: a } is missing".
  - multi-line: an error on line 3 reports line 3 and its column.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** a recursive-descent reader. **Step 4: Run** — PASS. **Step 5: Commit** `feat(api): read JSON with positions in plain words`.

### Task 3: The shop takes writes: customers, QUERY, and content negotiation

**Files:** Modify `packages/api/src/shop.ts`, `packages/api/src/reference.ts`, `packages/api/src/shop.test.ts`; create `packages/api/src/customers.ts` if `shop.ts` would pass ~300 lines.

New endpoints (each listed in `SHOP_API`):

| Method | Path | does | note |
|---|---|---|---|
| POST | `/v1/customers` | creates a customer | Send JSON with name and email. |
| PUT | `/v1/customers/{id}` | replaces a customer | Send every field: what you leave out is cleared. |
| PATCH | `/v1/customers/{id}` | changes part of a customer | Send only what changes, as a merge patch. |
| DELETE | `/v1/customers/{id}` | deletes a customer | Only customers with no orders. |
| QUERY | `/v1/products` | searches the products with a JSON body | Filters: category, min_price, max_price, in_stock. |

Rules (details are exact copy):
- **Content-Type** (POST, PUT, QUERY: `application/json`; PATCH: also `application/merge-patch+json`; parameters and case ignored). Missing → 415 "The body needs a Content-Type: application/json header, so the shop knows how to read it." Other type → 415 "The shop reads JSON bodies, and this one says it's text/plain. Send Content-Type: application/json." (the type as sent, without parameters).
- **Body:** empty → 400 "The request has no body: send it as JSON."; unreadable → 400 "The body isn't valid JSON: line L, column C: <message>."; not an object → 422 "The body must be a JSON object, like {\"name\": \"Asha Rao\"}."
- **Customer fields:** `name` (required text, not empty), `email` (required text with a part before and after one @), `city` (text or null, optional), `country` (text, optional, default "India"); other fields ignored. Problems → 422, detail "The customer has N problem(s): <field> <message>; …", `errors` listing each: "is required", "must be text", "can't be empty", "must be an email address, like asha@example.com", "can't be removed" (null for name, email or country in a patch).
- **Email clash** (case-insensitive, ignoring the customer's own email on PUT/PATCH) → 409 "Customer 3 already has that email."
- POST → 201, `Location: /v1/customers/21`, body the customer. PUT → 200, a full replacement (city null and country "India" unless sent). PATCH → 200, merge patch (RFC 7396). DELETE → 204, no body, no Content-Type; a customer with orders → 409 "Customer 3 has 7 orders, so the shop keeps them." ("1 order" when one). Missing id → 404 as reads.
- **QUERY /v1/products:** body an object of filters; unknown key → 422 "The shop can't filter by colour. It filters by category, min_price, max_price and in_stock."; `min_price`/`max_price` not a number → 422 "max_price must be a number, like 600, not text like \"600\"."; `in_stock` not a boolean → 422 "in_stock must be true or false, without quotes."; `category` not text → 422 "category must be text, like \"Books\"." Prices inclusive; `in_stock: true` means stock > 0. Paged like GET.
- **Accept:** present and naming neither `*/*`, `application/*` nor `application/json` → 406 "The shop answers in JSON only. Send Accept: application/json, or leave Accept off." Checked after routing, before the handler.
- `/v1/products` replies carry `Accept-Query: application/json`.

- [ ] **Step 1: Failing tests** for every rule above with the exact copy, plus Review Focus 1, 2, 4 and 5: `[]`, `"x"`, `12` → 422; `application/json; charset=utf-8` and `APPLICATION/JSON` accepted; `Accept: */*`, `application/*`, `text/html, application/json;q=0.9` → 200, `Accept: text/html` → 406; `KABIR.MEHTA@EXAMPLE.COM` clashes; PUT keeping customer 7's own email → 200. State: POST then GET finds 21; DELETE then GET → 404; two shops stay apart.
- [ ] **Step 2: Run** `pnpm vitest run packages/api` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS (PR 1's tests included). **Step 5: Commit** `feat(api): customers you can create, replace, change and delete; QUERY; Accept`.

### Task 4: ETags, 304, and the staff report behind a token

**Files:** Modify `packages/api/src/shop.ts`, `packages/api/src/reference.ts`, `packages/api/src/shop.test.ts`.

- Every 200 reply to GET or HEAD carries `ETag: "<8 hex>"` (FNV-1a 32 of the body) and `Cache-Control: no-cache`. `If-None-Match` naming that tag (exact, `W/` prefix allowed, in a comma list, or `*`) → 304 `Not Modified` with `ETag` and `Cache-Control`, no body, no Content-Type.
- `GET /v1/reports/sales` (does "gets monthly sales, for staff"; note "Send Authorization: Bearer and a staff token."): no Authorization → 401, `WWW-Authenticate: Bearer realm="shop"`, detail "Sign in first: send Authorization: Bearer and your token."; not `Bearer <token>` → 401 "Send the token as Authorization: Bearer <token>."; unknown token → 401 "That token isn't one the shop gave out."; `kabir-token` → 403 "This report is for staff, and Kabir Mehta is signed in as a customer."; `staff-token` → 200 `{"data": [{"month": "2026-01", "orders": n, "revenue": n}, …], "next": null}` for each month with orders, cancelled orders left out of both counts.

- [ ] **Step 1: Failing tests:** ETag present and stable across shops; 304 for exact, weak, list and `*` (Review Focus 3); no 304 for another tag; after a PATCH the tag changes and the old tag gets 200; HEAD carries the ETag; each report case above; report months ascending, revenue the sum of non-cancelled totals.
- [ ] **Step 2–5:** run (FAIL), implement, run (PASS), commit `feat(api): ETags and 304; a staff-only report behind a bearer token`.

### Task 5: Reply-header claims, checker and page fixes, lesson 1 touch-ups

**Files:** Modify `packages/schema/src/api.ts` (+test), `content/apis/apis.content.test.ts`, `packages/api/src/check.ts` (+test), `apps/web/ui/api/ApiLessonView.tsx` (+test), `content/apis/what-is-an-api/lesson.ts`.

- `ApiStep.expect.headers?: Record<string, string>`: reply header values, names matched in any case; the content test checks them on the last reply.
- M-9: the path message uses an endpoint's phrase only for the same method; otherwise "Your request went to POST /v1/customers/{id}/orders, which only takes GET and HEAD."
- M-11: `run()` in `ApiLessonView` uses `try/finally`; a throw shows "Something went wrong checking that request. Try again." in the status line and re-enables Send.
- M-1: lesson 1's task `fitness` becomes `home` ("Ask for only the **Home** products."; solution `GET /v1/products?category=Home`).
- Lesson 1's summaries stop counting endpoints ("seven requests" → "every request").

- [ ] **Step 1: Failing tests:** schema accepts `expect.headers`; content test fails a step whose header claim is wrong (a unit test on the helper `headerClaims(reply, claims): string[]` exported from `@tintelix/api` walk.ts); the M-9 message; a `send` that throws leaves Send enabled with the message; lesson 1 `home` task passes and `GET /v1/products?cursor=MTI` doesn't.
- [ ] **Step 2–5:** run (FAIL), implement, run (PASS), commit `fix(apis): header claims, clearer path message, Send never sticks, lesson 1 tidy-ups`.

### Task 6: Lessons 2 and 3

**Files:** Create `content/apis/request-and-response/lesson.ts`, `content/apis/http-methods/lesson.ts`; modify `content/index.ts`.

Lesson 2, "One request, one reply" (8 steps; App default: form, `shop.tintelix.app/account`, "Your details", title `name`, meta `email`):

| id | tag | request | expect |
|---|---|---|---|
| one-exchange | request | `GET /v1/products/3` | 200, `/name` "Power Bank" |
| request-line | concept | — | — |
| headers-out | request | `GET /v1/products/3` + `Accept: application/json` | 200, header `Content-Type: application/json` |
| a-body-out | request | `POST /v1/customers` + JSON Asha Rao, asha.rao@example.com | 201, header `Location: /v1/customers/21`, `/id` 21 |
| create-then-read | predict | the POST `###` `GET /v1/customers/21` | 200; predict of status: 200 / 201 / 404 → 200 |
| blank-line | watch-out | the POST with JSON straight under the header | error "Leave a blank line before the body" |
| reply-headers | request | `GET /v1/customers/3` | 200, header `Content-Type: application/json`, `/name` "Kabir Mehta" |
| one-each | pattern | `GET /v1/products/3` `###` `GET /v1/products/99` `###` `GET /v1/products/5` | last 200, `/name` "USB-C Cable" |

Tasks: `neel` (create Neel Kapoor, neel.kapoor@example.com; starter missing email → 422; `headers: ["Location"]`), `customer-four-json` (`GET /v1/customers/4` + `Accept: application/json`; `sends: ["Accept"]`; starter without), `zoya` (POST Zoya Ali, zoya.ali@example.com `###` `GET /v1/customers/21`; starter the POST alone).

Lesson 3, "Read, create, replace, change, remove" (9 steps; App default: form, `shop.tintelix.app/admin/customers`, "Customer", title `name`, meta `city`):

| id | tag | request | expect |
|---|---|---|---|
| one-path | concept | — | — |
| get-reads | request | `GET /v1/customers/7` | 200, `/city` "Pune" |
| post-creates | request | POST Asha Rao | 201, header `Location: /v1/customers/21` |
| put-replaces | request | `PUT /v1/customers/7` name, email, city "Mumbai" | 200, `/city` "Mumbai", `/country` "India" |
| patch-changes | request | `PATCH /v1/customers/7` merge-patch `{"city": "Mumbai"}` | 200, `/city` "Mumbai", `/email` "arjun.desai@example.com" |
| put-forgets | watch-out | `PUT /v1/customers/7` name and email only | 200, `/city` null |
| delete-removes | predict | `DELETE /v1/customers/12` `###` `GET /v1/customers/12` | 404; predict of status: 200 / 204 / 404 → 404 |
| query-searches | pattern | `QUERY /v1/products` `{"category": "Electronics", "max_price": 2500}` | 200, items 3; App cards "Search results" (name, category, price) |
| safe-to-repeat | concept | — | — |

Tasks: `move-diya` (PATCH customer 2 city Vadodara; verify `GET /v1/customers/2`; starter a PUT with only the city), `remove-om` (DELETE customer 19; verify `GET /v1/customers/19`; starter `GET /v1/customers/19`), `replace-meera` (PUT customer 8: Meera Joshi, meera.joshi@example.com, Nagpur; starter a PATCH with the city), `cheap-fitness` (QUERY Fitness up to 1500; starter `GET /v1/products?category=Fitness`).

- [ ] **Step 1:** add both to `apiLessons` and run `pnpm vitest run content/apis` — Expected: FAIL until both lessons exist and every claim holds.
- [ ] **Step 2:** write the lessons; **Step 3:** run — PASS; **Step 4:** commit `feat(apis): lessons 2 and 3, Request and response, HTTP methods`.

### Task 7: Lessons 4 and 5

**Files:** Create `content/apis/status-codes/lesson.ts`, `content/apis/headers/lesson.ts`; modify `content/index.ts`.

Lesson 4, "What the three digits tell you" (9 steps):

| id | tag | request | expect |
|---|---|---|---|
| families | concept | — | — |
| no-content | request | `DELETE /v1/customers/17` | 204 |
| not-modified | request | `GET /v1/products/3` + `If-None-Match` (product 3's tag) | 304 |
| bad-request | request | POST with `"email": }` | 400, the reader's detail |
| who-are-you | predict | `GET /v1/reports/sales` | 401, header `WWW-Authenticate`; predict of status: 401 / 403 / 404 → 401 |
| not-for-you | request | the report with `Bearer kabir-token` | 403 |
| conflict | watch-out | `DELETE /v1/customers/3` | 409, `/detail` "Customer 3 has 7 orders, so the shop keeps them." |
| fix-and-resend | pattern | POST Asha with `"email": "asha.rao"` | 422, `/errors/0/field` "email" |
| server-side | concept | — | — |

Tasks: `staff-report` (report with `Bearer staff-token`; starter without Authorization), `delete-leela` (DELETE 20; verify; starter DELETE 3), `fix-the-email` (POST Ira Das, ira.das@example.com; starter "ira.das"; `headers: ["Location"]`), `fix-the-json` (POST Kunal Roy, kunal.roy@example.com; starter with a trailing comma).

Lesson 5, "The notes that ride with every message" (9 steps):

| id | tag | request | expect |
|---|---|---|---|
| notes | concept | — | — |
| what-you-want | request | product 3 + `Accept: application/json` | 200, header `Content-Type` |
| cant-give-that | request | product 3 + `Accept: text/html` | 406 |
| say-what-you-send | watch-out | POST Asha without Content-Type | 415 |
| who-you-are | request | the report with `Bearer staff-token` | 200, items (months with orders); App list "Monthly sales" (month, orders, revenue) |
| etag | request | `GET /v1/products/3` | 200, headers `ETag` (product 3's tag), `Cache-Control: no-cache` |
| not-modified | predict | product 3 `###` product 3 + `If-None-Match` | 304; predict of status: 200 / 304 / 404 → 304 |
| changed-new-tag | pattern | `GET /v1/customers/7` `###` PATCH city `###` GET + `If-None-Match` (the first tag) | 200, `/city` "Mumbai" |
| browser-headers | watch-out | product 3 + `Host: shop.example` | error "Browsers set Host themselves" |

Tasks: `send-the-type` (POST Ravi Iyer, ravi.iyer@example.com with Content-Type; starter without; `headers: ["Location"]`), `only-if-changed` (product 5 + `If-None-Match` with product 5's tag; `sends: ["If-None-Match"]`; starter without), `json-please` (`GET /v1/orders/2` + `Accept: application/json`; `sends: ["Accept"]`; starter `Accept: text/html`).

- [ ] Steps as Task 6; commit `feat(apis): lessons 4 and 5, Status codes, Headers`.

### Task 8: Lesson 6

**Files:** Create `content/apis/json/lesson.ts`; modify `content/index.ts`.

Lesson 6, "Objects that travel as text" (8 steps):

| id | tag | request | expect |
|---|---|---|---|
| text-on-the-wire | concept | — | — |
| nested | request | `GET /v1/orders/2` | 200, `/items/0/product_id` (order 2's first item); app null |
| types | request | QUERY Books, `max_price` 600 | 200, items 2 |
| quoted-number | watch-out | QUERY `"max_price": "600"` | 422, `/detail` as Task 3 |
| missing-quote | predict | POST with `"Asha Rao,` (closing quote missing) | 400; predict of status: 201 / 400 / 422 → 400; `/detail` the reader's |
| null-removes | request | PATCH customer 4 merge-patch `{"city": null}` | 200, `/city` null |
| single-quotes | watch-out | POST with single quotes | 400 |
| escape-quotes | pattern | POST `"Anya \"Annie\" Roy"` | 201, `/name` `Anya "Annie" Roy` |

Tasks: `fix-the-quotes` (POST Sara Ali, sara.ali@example.com; starter single quotes; `headers: ["Location"]`), `number-not-text` (QUERY Home up to 900; starter `"900"`), `remove-the-city` (PATCH customer 9 `{"city": null}`; verify; starter `{"city": ""}`), `in-stock-only` (QUERY Home with `"in_stock": true`; starter `"true"`).

- [ ] Steps as Task 6; commit `feat(apis): lesson 6, JSON`.

### Task 9: Smoke checks for the new lessons

**Files:** Modify `apps/web/e2e/lesson_smoke.py` (`api_module1` added to `main`'s list).

- [ ] `api_module1`: through the real worker in Chrome: lesson 3's `query-searches` step sends a `QUERY` request (seen with `page.on("request")`) and shows 3 cards; lesson 3 task `move-diya` solved with its solution; lesson 5's `not-modified` step shows "304 Not Modified" and "No body." after the prediction; lesson 6 task `fix-the-quotes` starter gets "Check the status" and the solution solves it; `/apis` shows "6 open now".
- [ ] Run it with `api_walkthrough` and `api_tasks` on the dev server — all `ok:`; commit `test(e2e): smoke checks for lessons 2–6`.
