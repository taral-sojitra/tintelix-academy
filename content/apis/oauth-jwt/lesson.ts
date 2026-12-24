import type { ApiLesson } from "@tintelix/schema";

/** Kabir's access token, as the token endpoint issues it at the shop's 10:00 UTC. */
export const KABIR_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6ImF0K2p3dCIsImtpZCI6IjIwMjYtMTEifQ.eyJpc3MiOiJodHRwczovL2F1dGgudGludGVsaXguYXBwIiwic3ViIjoiMyIsImF1ZCI6Imh0dHBzOi8vYXBpLnRpbnRlbGl4LmFwcCIsImNsaWVudF9pZCI6InNob3AtYW5kcm9pZCIsInNjb3BlIjoib3JkZXJzOnJlYWQgcHJvZmlsZSIsImlhdCI6MTc5MzUyNzIwMCwiZXhwIjoxNzkzNTMwODAwLCJqdGkiOiJrYWJpci0xIn0.pKuILjcipUSTgF6OhuFdSuB48FtjbwzNQ8_pL020Zn4";
/** The token the app held before: issued at 08:00, expired at 09:00 UTC. */
export const EXPIRED_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6ImF0K2p3dCIsImtpZCI6IjIwMjYtMTEifQ.eyJpc3MiOiJodHRwczovL2F1dGgudGludGVsaXguYXBwIiwic3ViIjoiMyIsImF1ZCI6Imh0dHBzOi8vYXBpLnRpbnRlbGl4LmFwcCIsImNsaWVudF9pZCI6InNob3AtYW5kcm9pZCIsInNjb3BlIjoib3JkZXJzOnJlYWQgcHJvZmlsZSIsImlhdCI6MTc5MzUyMDAwMCwiZXhwIjoxNzkzNTIzNjAwLCJqdGkiOiJrYWJpci0wIn0.6APIHifbKer8K1Vq4u1oMl4AykdBdgcgDaYj6FSZCqU";
/** Kabir's token with its payload edited to say sub 18, keeping the old signature. */
export const TAMPERED_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6ImF0K2p3dCIsImtpZCI6IjIwMjYtMTEifQ.eyJpc3MiOiJodHRwczovL2F1dGgudGludGVsaXguYXBwIiwic3ViIjoiMTgiLCJhdWQiOiJodHRwczovL2FwaS50aW50ZWxpeC5hcHAiLCJjbGllbnRfaWQiOiJzaG9wLWFuZHJvaWQiLCJzY29wZSI6Im9yZGVyczpyZWFkIHByb2ZpbGUiLCJpYXQiOjE3OTM1MjcyMDAsImV4cCI6MTc5MzUzMDgwMCwianRpIjoia2FiaXItMSJ9.pKuILjcipUSTgF6OhuFdSuB48FtjbwzNQ8_pL020Zn4";
const AUTHORIZE =
  "GET https://auth.tintelix.app/authorize?response_type=code&client_id=shop-android&redirect_uri=https%3A%2F%2Fshop.tintelix.app%2Fcallback&scope=orders%3Aread%20profile&state=Xy7pQ2&code_challenge=UuNgjqvmI1hz2qDmVu0RZjts7QBEtkX_jp7iojxbktA&code_challenge_method=S256";
const FORM = "POST /oauth/token\nContent-Type: application/x-www-form-urlencoded\n\n";
const EXCHANGE = `${FORM}grant_type=authorization_code&code=QzX4mT8vK2pL&redirect_uri=https%3A%2F%2Fshop.tintelix.app%2Fcallback&client_id=shop-android&code_verifier=p7Rk2xVq9mWc4Lz8NtB3yHs6Jd1Fg5Ka0QeU2iToWnE`;

/** Lesson 14: the user signs in at the sign-in server, the app gets an access token, and the API checks the JWT itself (HLD's APIs plan). */
export const oauthJwtLesson: ApiLesson = {
  id: "api-oauth-jwt",
  home: "apis",
  slug: "oauth-jwt",
  topic: "OAuth 2.0 and JWT",
  title: "Let the app act for the user",
  promise: "Follow a sign-in from the browser to an access token, send the token, and see how the API checks a JWT without asking anyone.",
  minutes: 15,
  level: 3,
  buildsOn: ["api-api-keys"],
  shop: { oauth: true },
  walk: [
    {
      id: "roles",
      tag: "concept",
      title: "Four parties, no password shared",
      body: "An API key names an app. To read Kabir's orders the app needs Kabir's say-so, without ever holding his password. OAuth 2.0 splits the job: Kabir signs in at the **sign-in server** (auth.tintelix.app), the app gets an **access token**, and the **API** checks the token. A job with no user signs in as itself instead, with its own secret.",
      summary: "The endpoint list, with POST /oauth/token, GET /v1/me, PATCH /v1/me and GET /v1/me/orders.",
    },
    {
      id: "sign-in",
      tag: "request",
      title: "The browser goes to sign in",
      body: "The app opens the sign-in page with what it wants (`scope`), a random `state` to check on the way back, and a `code_challenge`: the SHA-256 hash of a secret only the app knows. Kabir signs in there, and the server sends the browser back to the app with a one-time `code`.",
      recorded: {
        request: AUTHORIZE,
        response: "HTTP/1.1 302 Found\nLocation: https://shop.tintelix.app/callback?code=QzX4mT8vK2pL&state=Xy7pQ2\nCache-Control: no-store",
        note: "this part happens between the browser and the sign-in server, outside the sandbox.",
      },
      summary: "A recorded exchange: the browser asks auth.tintelix.app/authorize for a code for shop-android with scope orders:read profile; after Kabir signs in, 302 Found sends it to shop.tintelix.app/callback with code QzX4mT8vK2pL and the same state.",
    },
    {
      id: "exchange",
      tag: "request",
      title: "Swap the code for tokens",
      body: "The app posts the code to the token endpoint with the secret behind the challenge, `code_verifier`. A stolen code is useless without it: that's **PKCE**. Back come an access token, good for an hour, and a refresh token.",
      request: EXCHANGE,
      hl: [4],
      expect: { status: 200, headers: { "Cache-Control": "no-store" }, json: [{ pointer: "/token_type", equals: "Bearer" }, { pointer: "/expires_in", equals: 3600 }, { pointer: "/scope", equals: "orders:read profile" }] },
      app: null,
      summary: "POST /oauth/token with the code and code_verifier gets 200 OK: an access_token, token_type Bearer, expires_in 3600, refresh_token rt_kabir_858eea and scope orders:read profile, with Cache-Control: no-store.",
    },
    {
      id: "inside-a-jwt",
      tag: "concept",
      title: "What's inside the token",
      body: 'The access token is a **JWT**: three base64url parts joined by dots. The header names the signing method, HS256. The payload holds claims: `"sub": "3"` (Kabir), `"scope": "orders:read profile"`, `"exp": 1793530800` (11:00 UTC). The signature is a hash of both, made with a key only the sign-in server and the API hold. The parts are encoded, not encrypted: anyone holding a token can read it.',
      summary: "The endpoint list. The token's payload: iss auth.tintelix.app, sub 3, aud api.tintelix.app, client_id shop-android, scope orders:read profile, iat 1793527200, exp 1793530800, jti kabir-1.",
    },
    {
      id: "use-it",
      tag: "request",
      title: "Send it as a Bearer token",
      body: "Whoever bears the token can use it, so it travels as `Authorization: Bearer` on every request. `/v1/me/orders` reads `sub` to know whose orders: Kabir's seven.",
      request: `GET /v1/me/orders\nAuthorization: Bearer ${KABIR_TOKEN}`,
      expect: { status: 200, items: 7 },
      app: { kind: "list", url: "shop.tintelix.app/account/orders", title: "My orders", fields: { title: "ordered_at", meta: "status", amount: "total" } },
      summary: "GET /v1/me/orders with Kabir's token gets 200 OK with his seven orders: 2, 5, 15, 19, 20, 35 and 51.",
    },
    {
      id: "tampered",
      tag: "predict",
      title: "Edit the payload, keep the signature",
      body: "Someone base64url-decodes Kabir's token, changes `sub` to 18 (Riya Sen), encodes it again and keeps the old signature.",
      request: `GET /v1/me/orders\nAuthorization: Bearer ${TAMPERED_TOKEN}`,
      expect: { status: 401, json: [{ pointer: "/detail", equals: "The signature doesn't match." }] },
      app: null,
      predict: {
        ask: "What does the API answer?",
        options: ["200", "401", "403"],
        answer: 1,
        of: "status",
        why: "401: the API recomputes the signature over the edited payload with its key, and it doesn't match. Without the key nobody can make a token for Riya, which is the whole point of signing.",
      },
      summary: "GET /v1/me/orders with the edited token gets 401 Unauthorized: The signature doesn't match.",
    },
    {
      id: "expired",
      tag: "watch-out",
      title: "Access tokens expire",
      body: "The app's previous token ran out at 09:00 UTC. The API says so in `WWW-Authenticate`. Rather than make Kabir sign in again, the app swaps its refresh token for a new pair: your second task.",
      request: `GET /v1/me/orders\nAuthorization: Bearer ${EXPIRED_TOKEN}`,
      expect: { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="shop", error="invalid_token", error_description="The access token expired"' } },
      app: null,
      summary: 'GET /v1/me/orders with the expired token gets 401 Unauthorized with WWW-Authenticate: Bearer realm="shop", error="invalid_token", error_description="The access token expired".',
    },
    {
      id: "scopes",
      tag: "request",
      title: "Scope limits what it can do",
      body: "Kabir let the app read his orders and profile, nothing more. Changing his profile needs `profile:write`, which this token doesn't carry: **403**, a valid token that isn't allowed to do this.",
      request: `PATCH /v1/me\nAuthorization: Bearer ${KABIR_TOKEN}\nContent-Type: application/merge-patch+json\n\n{"city": "Pune"}`,
      expect: { status: 403, headers: { "WWW-Authenticate": 'Bearer realm="shop", error="insufficient_scope", scope="profile:write"' } },
      app: null,
      summary: "PATCH /v1/me with Kabir's token gets 403 Forbidden: This token's scope is orders:read profile. This needs profile:write.",
    },
    {
      id: "no-lookup",
      tag: "concept",
      title: "Checked without a lookup",
      body: "The API checked each token on its own: the signature shows it was made with the key only the sign-in server and the API hold, and `exp`, `aud` and `scope` say the rest. No database call per request, which is why JWTs scale. The cost: a token can't be cancelled before it expires, so they're kept short, and refresh tokens do the long-term work.",
      summary: "The endpoint list again: /v1/me and /v1/me/orders need a token, POST /oauth/token issues them.",
    },
  ],
  syntax: {
    code: `${FORM}grant_type=refresh_token&refresh_token=rt_…&client_id=shop-android\n\nGET /v1/me/orders\nAuthorization: Bearer eyJhbGciOi…`,
    notes: [
      "Code flow: sign in in the browser → code → `POST /oauth/token` with `code_verifier` → access and refresh tokens.",
      "Send `Authorization: Bearer <token>`. 401 means a bad or expired token; 403 means a good token without the scope.",
      "A JWT's payload is readable by anyone; its signature can't be forged without the key.",
    ],
  },
  mistake: "Treating a JWT as secret or as unchangeable. Anyone can read its payload, so keep secrets out; and the API must check the signature, the expiry and the scope every time.",
  tasks: [
    {
      id: "profile-bearer",
      prompt: "This request gets a **401**. Fix its Authorization header to get **Kabir's profile**.",
      starter: `GET /v1/me\nAuthorization: ${KABIR_TOKEN}`,
      hint: "Write the scheme, Bearer and a space, before the token.",
      solution: `GET /v1/me\nAuthorization: Bearer ${KABIR_TOKEN}`,
    },
    {
      id: "refresh",
      prompt: "The app's access token expired. Get a new pair with its refresh token, `rt_kabir_858eea`, instead of asking Kabir to sign in again.",
      starter: `GET /v1/me/orders\nAuthorization: Bearer ${EXPIRED_TOKEN}`,
      hint: "POST a form to /oauth/token: grant_type=refresh_token, the refresh_token, and client_id=shop-android.",
      solution: `${FORM}grant_type=refresh_token&refresh_token=rt_kabir_858eea&client_id=shop-android`,
    },
    {
      id: "report-job",
      prompt: "The nightly sales report job runs with no one signed in, so there's no code to swap. Get it a token with its own credentials: client `report-job`, secret `cs_report_4e1b9d`, scope `reports:read`.",
      starter: `${FORM}grant_type=authorization_code&client_id=report-job`,
      hint: "The grant for a client acting as itself is client_credentials. Send client_id and client_secret in the form, or as Authorization: Basic, which RFC 6749 prefers; and scope.",
      solution: `${FORM}grant_type=client_credentials&client_id=report-job&client_secret=cs_report_4e1b9d&scope=reports:read`,
    },
  ],
  cheatsheet: [
    { heading: "Code flow", text: ["Browser to `/authorize` with `code_challenge` → code → `POST /oauth/token` with `code_verifier` (PKCE)."] },
    { heading: "Using tokens", text: ["`Authorization: Bearer <token>`. Expired: swap the refresh token at `/oauth/token`. 403 `insufficient_scope`: ask for more at sign-in."] },
    { heading: "JWT", text: ["header.payload.signature, base64url. Readable by anyone; the API checks signature, `exp`, `aud` and `scope`."] },
  ],
};
