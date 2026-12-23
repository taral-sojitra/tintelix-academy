# APIs PR 4: Security (lessons 13–15) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 13 (API keys), 14 (OAuth 2.0 and JWT) and 15 (CORS), with the shop switches they need: API keys with a quota, an OAuth token endpoint issuing signed JWTs, CORS answers to `Origin` and preflights, and walkthrough steps that show a recorded exchange the sandbox can't run.

**Architecture:** Three new `ShopOptions` flags (`apiKeys`, `oauth`, `cors`) layered on `createShop`, like PR 3's `versioning`: a check before routing (keys, bearer tokens), new routes (`/v1/keys…`, `/oauth/token`, `/v1/me…`), and a pass after the handler (CORS headers). A pure-TypeScript SHA-256/HMAC (`crypto.ts`) signs and verifies HS256 JWTs and PKCE challenges with no DOM and no async, so Node tests and the browser run the same code. Requests carrying headers only a browser writes (`Origin`, `Access-Control-Request-*`) parse, and the transport answers them in the page with a note, since `fetch` can't send them.

**Tech Stack:** TypeScript, Zod 4, React 19, Vitest 5, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-apis-design.md` (Non-goals: sign-in half of OAuth and real cross-origin traffic shown as recorded data or answered by the mock; per-lesson switch "API keys").

## Global Constraints

- Clock: `TODAY = "2026-11-01"` stays; add `NOW = 1793527200` (2026-11-01T10:00:00Z). Next midnight UTC = `1793577600`; `Retry-After` at quota = `50400`.
- OAuth 2.1 is still an Internet-Draft (-17, Oct 2026): lessons say OAuth 2.0 with PKCE (RFC 7636) as RFC 9700 recommends. Bearer usage RFC 6750; JWT RFC 7519; access-token JWT profile RFC 9068 (`typ: "at+jwt"`); JWT BCP RFC 8725.
- No RateLimit-* headers (draft-ietf-httpapi-ratelimit-headers-12 still changing): quota is shown by `GET /v1/keys/current`.
- Every lesson value comes from the shop and is pinned by the content test; tokens and keys in lesson text are computed by the code, then pasted.
- Commit trailer and PR body footer as in PRs 1–3. Don't run prettier. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__`.
- Per-task verification includes `pnpm typecheck` (PR 3 review lesson).

## Review Focus

1. A request with a valid key in the header **and** `api_key` in the URL gets the 401 about URLs, never a 200.
2. A JWT whose payload was edited, whose `alg` is `none` or `HS512`, or that is cut short gets 401 `invalid_token`, never a 200 or a crash.
3. A preflight from an origin not on the list, or for a method the route doesn't take, gets no `Access-Control-Allow-*` headers.
4. A run mixing fetched and in-page requests keeps their order (the sandbox's queue).
5. Quota: failed key checks don't count; the 6th counted request on the test key gets 429; every fresh shop starts at 0.

Each line has a test in the task that owns the code.

---

### Task 1: SHA-256, HMAC, base64url and HS256 JWTs

**Files:** Create `packages/api/src/crypto.ts`, `packages/api/src/crypto.test.ts`.

**Interfaces — Produces:** `sha256(data: Uint8Array): Uint8Array`; `hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array`; `b64url(bytes: Uint8Array): string`; `fromB64url(s: string): Uint8Array | null`; `utf8(s: string): Uint8Array`; `pkceChallenge(verifier: string): string`; `signJwt(header: object, payload: object, secret: string): string`; `readJwt(token: string, secret: string): { ok: true; header: Record<string, unknown>; payload: Record<string, unknown> } | { ok: false; why: "shape" | "alg" | "signature" }`.

- [ ] Tests first: SHA-256 of `""` = `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, of `"abc"` = `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`, of 1,000,000 × `"a"` = `cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0`; HMAC RFC 4231 case 2 (`"Jefe"`, `"what do ya want for nothing?"`) = `5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843` and case 6 (131 × 0xaa key) = `60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54`; RFC 7636 App. B `pkceChallenge("dBjftJeZ4CVP-mJ92ZXQKDFJE5Gcw-BhB7XtVHWxBtU")` = `"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"`; `signJwt` round-trips through `readJwt`; an edited payload → `signature`; `alg: "none"` and `"HS512"` → `alg`; two parts, bad base64url, non-JSON → `shape`; `fromB64url` refuses `=` padding and `+`/`/`.
- [ ] Implement. `readJwt` compares signatures in constant time over the bytes.
- [ ] `pnpm vitest run packages/api/src/crypto.test.ts && pnpm typecheck`; commit `feat(api): SHA-256, HMAC and HS256 JWTs in plain TypeScript`.

### Task 2: API keys and a daily quota

**Files:** Create `packages/api/src/keys.ts`, `packages/api/src/keys.test.ts`; modify `shop.ts` (`ShopOptions.apiKeys`, check before routing, routes), `reference.ts`, `openapi.ts`, `index.ts`.

**Interfaces — Produces:** `ShopOptions.apiKeys?: boolean`; keys `1 tx_live_9f2c4e7a1b` (Tintelix Android, quota 10000, created 2026-03-04), `2 tx_test_5d81c3` (Kabir's test script, quota 5, created 2026-10-30), `3 tx_live_2b6d0e44f8` (Tintelix Android, created 2025-11-12, revoked 2026-10-28). New keys get the caller's prefix + the first 10 hex of `sha256("tintelix-key-<id>")`, ids from 4.

- Every request in an `apiKeys` shop checks `X-API-Key` first (before routing): missing → 401 `Send your app's API key in the X-API-Key header.`; unknown → `That API key isn't one the shop issued. Check you copied all of it.`; revoked → `That API key was revoked on <date>. Use the key that replaced it.`; `api_key` or `key` in the query (even beside a good header) → `Send the key in the X-API-Key header, not the URL: URLs are saved in logs and browser history.` All 401s carry `WWW-Authenticate: ApiKey realm="shop", header="X-API-Key"`.
- A passing check counts one request against the key; over quota → 429, `Retry-After: 50400`, `This key has used all <q> of today's requests. The quota resets at midnight UTC.` (not counted).
- Routes: `GET /v1/keys/current` → `{id, app, quota, used, resets_at: "2026-11-02T00:00:00Z"}`; `GET /v1/keys` → `{data: [{id, app, ends_with, created, revoked}], next: null}` for the caller's app; `POST /v1/keys` → 201 `{id, app, key, ends_with, created, revoked: null}`, `Location: /v1/keys/<id>`; `DELETE /v1/keys/{id}` → 204 for the app's own key (sets `revoked: "2026-11-01"`), 404 `This app has no key with id <id>.` otherwise.
- Endpoint lines (only with `apiKeys`): the four above; OpenAPI adds `apiKey` security scheme (`in: header, name: X-API-Key`) applied to every operation, and the `ApiKey`/`KeyUsage` schemas.
- [ ] Tests (keys.test.ts) for every message above, the counting rules (Review Focus 1 and 5), rotation (POST then DELETE then the old key gets the revoked 401, the new key works), the plain shop unchanged, endpoint lines ↔ routes, OpenAPI operations ↔ lines.
- [ ] Implement; `pnpm vitest run packages/api && pnpm typecheck`; commit `feat(api): API keys with a daily quota`.

### Task 3: OAuth token endpoint and JWT-protected routes

**Files:** Create `packages/api/src/oauth.ts`, `packages/api/src/oauth.test.ts`; modify `shop.ts`, `reference.ts`, `openapi.ts`, `params.ts` (`/v1/me/orders` paging), `index.ts`.

**Interfaces — Produces:** `ShopOptions.oauth?: boolean`; exported constants for lessons/tests: `OAUTH = { code: "QzX4mT8vK2pL", clientId: "shop-android", redirectUri: "https://shop.tintelix.app/callback", verifier: "p7Rk2xVq9mWc4Lz8NtB3yHs6Jd1Fg5Ka0QeU2iToWnE", state: "Xy7pQ2", refresh: "rt_kabir_8d2f61", jobId: "report-job", jobSecret: "cs_report_4e1b9d" }`; `accessToken(claims)` for tests.

- `POST /oauth/token`, body `application/x-www-form-urlencoded` (else 400 `invalid_request`), replies JSON with `Cache-Control: no-store`; errors per RFC 6749 §5.2 as `{error, error_description}`:
  - `authorization_code` with `code`, `redirect_uri`, `client_id`, `code_verifier` → 200 `{access_token, token_type: "Bearer", expires_in: 3600, refresh_token: "rt_kabir_8d2f61", scope: "orders:read profile"}`; wrong code → `invalid_grant`; verifier whose S256 isn't the challenge → `invalid_grant` `code_verifier doesn't match the code_challenge sent to /authorize.`
  - `refresh_token` → new access token (jti `kabir-2`) and rotated refresh token `rt_kabir_3c9a07`; reusing the old one → `invalid_grant`.
  - `client_credentials` with `report-job`/`cs_report_4e1b9d` → token `sub: "report-job"`, `scope: "reports:read"`, no refresh token; wrong secret → `invalid_client`.
  - other grant → `unsupported_grant_type`.
- Access tokens: header `{"alg":"HS256","typ":"at+jwt","kid":"2026-11"}`, payload `{iss: "https://auth.tintelix.app", sub, aud: "https://shop.tintelix.app", client_id, scope, iat: NOW, exp: NOW + 3600, jti}` (code exchange jti `kabir-1`).
- `GET /v1/me` (scope `profile`) → customer 3; `GET /v1/me/orders` (scope `orders:read`, paged like orders); `PATCH /v1/me` needs `profile:write` → 403 `WWW-Authenticate: Bearer realm="shop", error="insufficient_scope", scope="profile:write"`. No token → 401 `WWW-Authenticate: Bearer realm="shop"` `Send an access token: Authorization: Bearer <token>.`; token without `Bearer ` → `Write the scheme before the token: Authorization: Bearer <token>.`; `access_token` in the URL → the URL 401; bad token → 401 `Bearer realm="shop", error="invalid_token", error_description="<why>"` with why = `The token isn't a JWT` / `The token isn't signed with HS256` / `The signature doesn't match` / `The access token expired` / `The token is for another API`. `GET /v1/reports/sales` also takes a JWT with `reports:read` in an `oauth` shop.
- [ ] Tests for each grant, error and route above, and Review Focus 2; endpoint lines and OpenAPI (oauth2 authorizationCode + clientCredentials flows) in step.
- [ ] Implement; verify; commit `feat(api): an OAuth token endpoint and JWT-checked routes`.

### Task 4: CORS answers and requests only a browser writes

**Files:** Create `packages/api/src/cors.test.ts`; modify `parse.ts`, `shop.ts`, `apps/web/ui/api/sandbox.ts`, `ApiWalkthrough.tsx`, `ApiLessonView.tsx`, tests.

**Interfaces — Produces:** `ShopOptions.cors?: boolean`; `builtByBrowser(req: HttpRequest): boolean` (has `Origin` or `Access-Control-Request-Method`/`-Headers`); the parser accepts those three headers.

- Allowed origins `https://shop.tintelix.app`, `https://admin.tintelix.app`. In a `cors` shop every reply to a request with `Origin` adds `Vary: Origin`, and for an allowed origin `Access-Control-Allow-Origin: <origin>` and `Access-Control-Expose-Headers: ETag, Location`.
- `OPTIONS` on a route: with `Origin` and `Access-Control-Request-Method` → 204 preflight; allowed origin and method → `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods: <route methods>`, `Access-Control-Allow-Headers: <requested ∩ {content-type, authorization, if-none-match, idempotency-key, x-api-key}>` (omitted when empty), `Access-Control-Max-Age: 600`; always `Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers`. Otherwise 204 with `Allow: <methods>, OPTIONS`. 405 `Allow` lists OPTIONS in a `cors` shop. No OPTIONS endpoint lines (like HEAD).
- The sandbox answers `builtByBrowser` requests in the page, in queue order; the walkthrough's and tasks' request notes say so.
- [ ] Tests: parser accepts the three headers; preflight replies; Review Focus 3 and 4 (sandbox test with a fetch spy: fetched, in-page, fetched keeps order and fetch is called twice).
- [ ] Implement; verify; commit `feat(api): CORS answers, and requests only a browser writes`.

### Task 5: Recorded exchanges in the walkthrough

**Files:** Modify `packages/schema/src/api.ts` (+test), create `packages/api/src/response.ts` (+test), modify `ApiWalkthrough.tsx` (+test), `content/apis/apis.content.test.ts`.

**Interfaces — Produces:** `ApiStep.recorded?: { request: string; response: string }` (not with `request` or `expect`); `parseResponse(text): { ok: true; response: HttpResponse } | { ok: false; message: string }`.

- The walkthrough shows the recorded request text and the parsed reply, no App panel, note `Recorded: this part happens between the browser and the sign-in server, outside the sandbox.`; content test: every recorded reply parses and every recorded request line is `METHOD URL`.
- [ ] Tests; implement; verify; commit `feat(apis): walkthrough steps can show a recorded exchange`.

### Task 6: Lesson 13, API keys

`content/apis/api-keys/lesson.ts`, `shop: { apiKeys: true }`, buildsOn `api-headers`. Walk: `no-key` (401 missing), `with-key` (200 product 3), `who-is-calling` (`/v1/keys/current`, used 1), `counted` predict (3 requests then current → used 3), `quota` watch-out (test key ×6 → 429, Retry-After 50400), `key-in-url` watch-out, `revoked` (key 3 → 401 revoked 2026-10-28), `second-key` pattern (POST /v1/keys then GET with the new key → 200), `keep-it-secret` concept. Tasks: `send-the-key`, `header-not-url`, `rotate` (POST then DELETE /v1/keys/1; verify GET /v1/keys with the new key).

### Task 7: Lesson 14, OAuth 2.0 and JWT

`content/apis/oauth-jwt/lesson.ts`, `shop: { oauth: true }`, buildsOn `api-api-keys`. Walk: `roles` concept, `sign-in` recorded (authorize → 302 with code), `exchange` (code → tokens), `inside-a-jwt` concept, `use-it` (`/v1/me/orders`, 7 items), `tampered` predict (sub 18 → 401), `expired` watch-out, `scopes` (PATCH /v1/me → 403), `no-lookup` concept. Tasks: `profile-bearer` (`GET /v1/me`, starter without `Bearer `), `refresh` (starter: expired token on orders), `report-job` (client credentials, starter `authorization_code` without a code). Plus `content/apis/oauth-jwt/oauth.test.ts`: the recorded code and challenge equal the shop's, decoded claims match the step text.

### Task 8: Lesson 15, CORS

`content/apis/cors/lesson.ts`, `shop: { cors: true }`, buildsOn `api-headers`. Walk: `same-origin` concept, `allowed` (GET product 3 from admin → ACAO), `not-allowed` predict (from `https://quiz.example`: 200 and data, no ACAO), `preflight` (OPTIONS customer 3 for PATCH + content-type from admin → 204), `preflight-refused` (same from quiz.example → no ACA headers), `servers-ignore-it` watch-out (no Origin → 200), `max-age` pattern, `not-security` concept. Tasks: `signup-preflight` (OPTIONS /v1/customers for POST + content-type from shop.tintelix.app), `own-site` (GET /v1/orders/7 from shop.tintelix.app, starter quiz.example), `auth-preflight` (OPTIONS /v1/reports/sales for GET + authorization from admin). Task `headers` name the CORS headers.

### Task 9: Smoke and the open count

`api_module3` in `lesson_smoke.py`: lesson 13 task `send-the-key` solves through the worker; lesson 14's recorded step shows "Recorded"; lesson 15's preflight step shows the in-page note and `Access-Control-Allow-Methods`; `/apis` shows 15 open. `api_subject` → 15.
