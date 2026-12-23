import { describe, expect, it } from "vitest";
import { b64url, pkceChallenge, readJwt, utf8 } from "./crypto";
import { header, type HttpResponse } from "./http";
import { accessToken, NOW, OAUTH } from "./oauth";
import { openApiDocument } from "./openapi";
import { parseRequests } from "./parse";
import { endpoints } from "./reference";
import { createShop, matchRoute, type Shop, type ShopOptions } from "./shop";

const O: ShopOptions = { oauth: true };
const sendAll = (shop: Shop, text: string): HttpResponse[] => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return p.requests.map((r) => shop.handle(r));
};
const ask = (text: string, options: ShopOptions = O) => sendAll(createShop(options), text).at(-1)!;
const body = (r: HttpResponse) => JSON.parse(r.body);
const form = (fields: string) => `POST /oauth/token\nContent-Type: application/x-www-form-urlencoded\n\n${fields}`;
const CODE = `grant_type=authorization_code&code=${OAUTH.code}&redirect_uri=${encodeURIComponent(OAUTH.redirectUri)}&client_id=${OAUTH.clientId}&code_verifier=${OAUTH.verifier}`;
const KABIR = accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "kabir-1" });
const EXPIRED = accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "kabir-0", iat: NOW - 7200, exp: NOW - 3600 });
const bearer = (token: string, line: string) => `${line}\nAuthorization: Bearer ${token}`;
const oauthError = (r: HttpResponse) => [r.status, body(r).error, body(r).error_description];

describe("the token endpoint", () => {
  it("swaps the code for tokens, with PKCE", () => {
    const r = ask(form(CODE));
    expect(r.status).toBe(200);
    expect(header(r.headers, "Cache-Control")).toBe("no-store");
    expect(body(r)).toEqual({ access_token: KABIR, token_type: "Bearer", expires_in: 3600, refresh_token: OAUTH.refresh, scope: "orders:read profile" });
    expect(OAUTH.refresh).toBe("rt_kabir_858eea");
    expect(OAUTH.challenge).toBe(pkceChallenge(OAUTH.verifier));
  });

  it("signs an RFC 9068 access token", () => {
    const [h, p] = KABIR.split(".").slice(0, 2).map((part) => JSON.parse(Buffer.from(part!, "base64url").toString()));
    expect(h).toEqual({ alg: "HS256", typ: "at+jwt", kid: "2026-11" });
    expect(p).toEqual({ iss: "https://auth.tintelix.app", sub: "3", aud: "https://api.tintelix.app", client_id: "shop-android", scope: "orders:read profile", iat: NOW, exp: NOW + 3600, jti: "kabir-1" });
    expect(readJwt(KABIR, "wrong").ok).toBe(false);
    expect(NOW).toBe(1793527200);
  });

  it("explains a request it can't take", () => {
    expect(oauthError(ask(`POST /oauth/token\nContent-Type: application/json\n\n{"grant_type": "authorization_code"}`))).toEqual([400, "invalid_request", "Send the form as application/x-www-form-urlencoded, like grant_type=authorization_code&code=…"]);
    expect(oauthError(ask(form(`code=${OAUTH.code}`)))).toEqual([400, "invalid_request", "Send grant_type: authorization_code, refresh_token or client_credentials."]);
    expect(oauthError(ask(form("grant_type=password&username=kabir")))).toEqual([400, "unsupported_grant_type", "The shop's token endpoint takes authorization_code, refresh_token or client_credentials."]);
    expect(oauthError(ask(form(CODE.replace(`&code_verifier=${OAUTH.verifier}`, ""))))).toEqual([400, "invalid_request", "The token request is missing code_verifier."]);
    expect(oauthError(ask(form("grant_type=authorization_code")))).toEqual([400, "invalid_request", "The token request is missing code, redirect_uri, client_id, code_verifier."]);
  });

  it("refuses a wrong code, client, redirect or verifier", () => {
    expect(oauthError(ask(form(CODE.replace(OAUTH.code, "QzX4mT8vK2pM"))))).toEqual([400, "invalid_grant", "That code isn't valid. Codes work once, for the client they were issued to."]);
    expect(oauthError(ask(form(CODE.replace("client_id=shop-android", "client_id=shop-ios"))))).toEqual([400, "invalid_client", "No client is registered as shop-ios."]);
    expect(oauthError(ask(form(CODE.replace("callback", "home"))))).toEqual([400, "invalid_grant", "redirect_uri must be the one sent to /authorize."]);
    expect(oauthError(ask(form(CODE.replace(OAUTH.verifier, `${OAUTH.verifier.slice(0, -1)}x`))))).toEqual([400, "invalid_grant", "code_verifier doesn't match the code_challenge sent to /authorize."]);
    const twice = sendAll(createShop(O), `${form(CODE)}\n\n###\n${form(CODE)}`);
    expect(oauthError(twice[1]!)[1]).toBe("invalid_grant");
  });

  it("swaps a refresh token once, for a new pair", () => {
    const [first, second, again] = sendAll(
      createShop(O),
      [form(`grant_type=refresh_token&refresh_token=${OAUTH.refresh}&client_id=shop-android`), form("grant_type=refresh_token&refresh_token=rt_kabir_62cc2f&client_id=shop-android"), form(`grant_type=refresh_token&refresh_token=${OAUTH.refresh}&client_id=shop-android`)].join("\n\n###\n"),
    );
    expect(body(first!)).toEqual({ access_token: accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "kabir-2" }), token_type: "Bearer", expires_in: 3600, refresh_token: "rt_kabir_62cc2f", scope: "orders:read profile" });
    expect(body(second!).refresh_token).toBe("rt_kabir_d39cf9");
    expect(oauthError(again!)).toEqual([400, "invalid_grant", "That refresh token isn't valid: each one works once."]);
    expect(oauthError(ask(form(`grant_type=refresh_token&refresh_token=${OAUTH.refresh}`)))).toEqual([400, "invalid_request", "The token request is missing client_id."]);
  });

  it("takes the client's credentials as HTTP Basic too, as RFC 6749 requires", () => {
    const basic = (id: string, secret: string) => `Authorization: Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
    const job = (auth: string, fields: string) => `POST /oauth/token\nContent-Type: application/x-www-form-urlencoded\n${auth}\n\n${fields}`;
    const r = ask(job(basic(OAUTH.jobId, OAUTH.jobSecret), "grant_type=client_credentials&scope=reports%3Aread"));
    expect([r.status, body(r).scope]).toEqual([200, "reports:read"]);
    const bad = ask(job(basic(OAUTH.jobId, "nope"), "grant_type=client_credentials"));
    expect([bad.status, body(bad).error, header(bad.headers, "WWW-Authenticate")]).toEqual([401, "invalid_client", 'Basic realm="tintelix"']);
    expect(oauthError(ask(job(basic(OAUTH.jobId, OAUTH.jobSecret), `grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=${OAUTH.jobSecret}`)))).toEqual([400, "invalid_request", "Send the client's credentials one way: in Authorization: Basic or in the form, not both."]);
    expect(ask(job("Authorization: Basic !!!", "grant_type=client_credentials")).status).toBe(401);
  });

  it("gives a job only the scope it may have", () => {
    expect(oauthError(ask(form(`grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=${OAUTH.jobSecret}&scope=admin`)))).toEqual([400, "invalid_scope", "report-job may ask for reports:read only."]);
    expect(oauthError(ask(form(`grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=${OAUTH.jobSecret}&scope=orders:read`)))[1]).toBe("invalid_scope");
    expect(body(ask(form(`grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=${OAUTH.jobSecret}`))).scope).toBe("reports:read");
  });

  it("gives a job with no user a token of its own", () => {
    const r = ask(form(`grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=${OAUTH.jobSecret}&scope=reports:read`));
    expect(body(r)).toEqual({ access_token: accessToken({ sub: "report-job", client_id: "report-job", scope: "reports:read", jti: "job-1" }), token_type: "Bearer", expires_in: 3600, scope: "reports:read" });
    expect(oauthError(ask(form(`grant_type=client_credentials&client_id=${OAUTH.jobId}&client_secret=nope`)))).toEqual([400, "invalid_client", "The client_id and client_secret don't match."]);
    const job = body(r).access_token as string;
    expect(ask(bearer(job, "GET /v1/reports/sales")).status).toBe(200);
    expect(ask(bearer(KABIR, "GET /v1/reports/sales")).status).toBe(403);
    expect(ask(bearer("staff-token", "GET /v1/reports/sales")).status).toBe(200);
  });
});

describe("routes that need an access token", () => {
  it("answers for the token's user", () => {
    expect(body(ask(bearer(KABIR, "GET /v1/me"))).name).toBe("Kabir Mehta");
    const orders = ask(bearer(KABIR, "GET /v1/me/orders"));
    expect(body(orders).data.map((o: { id: number }) => o.id)).toEqual([2, 5, 15, 19, 20, 35, 51]);
    expect(body(ask(bearer(KABIR, "GET /v1/me/orders?limit=2"))).next).toBe("/v1/me/orders?limit=2&cursor=NQ");
  });

  it("asks for a token, the right way", () => {
    const none = ask("GET /v1/me/orders");
    expect([none.status, body(none).detail, header(none.headers, "WWW-Authenticate")]).toEqual([401, "Send an access token: Authorization: Bearer <token>.", 'Bearer realm="shop"']);
    expect(body(ask(`GET /v1/me\nAuthorization: ${KABIR}`)).detail).toBe("Write the scheme before the token: Authorization: Bearer <token>.");
    expect(body(ask(`GET /v1/me/orders?access_token=${KABIR}`)).detail).toBe("Send the token in the Authorization header, not the URL: URLs are saved in logs and browser history.");
    expect(body(ask(bearer(KABIR, `GET /v1/me/orders?access_token=${KABIR}`))).detail).toBe("Send the token in the Authorization header, not the URL: URLs are saved in logs and browser history.");
  });

  it.each([
    ["an expired token", EXPIRED, "The access token expired"],
    ["an edited payload", `${KABIR.split(".")[0]}.${b64url(utf8(JSON.stringify({ iss: "https://auth.tintelix.app", sub: "18", aud: "https://api.tintelix.app", client_id: "shop-android", scope: "orders:read profile", iat: NOW, exp: NOW + 3600, jti: "kabir-1" })))}.${KABIR.split(".")[2]}`, "The signature doesn't match"],
    ["alg none", `${b64url(utf8('{"alg":"none","typ":"at+jwt"}'))}.${KABIR.split(".")[1]}.`, "The token isn't signed with HS256"],
    ["HS512", accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "x" }, { alg: "HS512" }), "The token isn't signed with HS256"],
    ["a cut-short token", KABIR.slice(0, 80), "The token isn't a JWT"],
    ["an ID token", accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "x" }, { typ: "JWT" }), "The token isn't an access token"],
    ["another API's token", accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "x", aud: "https://maps.example" }), "The token is for another API"],
  ])("refuses %s", (_, token, why) => {
    const r = ask(bearer(token, "GET /v1/me/orders"));
    expect([r.status, body(r).detail]).toEqual([401, `${why}.`]);
    expect(header(r.headers, "WWW-Authenticate")).toBe(`Bearer realm="shop", error="invalid_token", error_description="${why}"`);
  });

  it("checks the scope", () => {
    const r = ask(`${bearer(KABIR, "PATCH /v1/me")}\nContent-Type: application/merge-patch+json\n\n{"city": "Pune"}`);
    expect([r.status, body(r).detail]).toEqual([403, "This token's scope is orders:read profile. This needs profile:write."]);
    expect(header(r.headers, "WWW-Authenticate")).toBe('Bearer realm="shop", error="insufficient_scope", scope="profile:write"');
    const job = accessToken({ sub: "report-job", client_id: "report-job", scope: "reports:read", jti: "job-1" });
    expect(ask(bearer(job, "GET /v1/me/orders")).status).toBe(403);
    const writer = accessToken({ sub: "3", client_id: "shop-android", scope: "profile profile:write", jti: "w" });
    expect(body(ask(`${bearer(writer, "PATCH /v1/me")}\nContent-Type: application/merge-patch+json\n\n{"city": "Pune"}`)).city).toBe("Pune");
  });

  it("leaves the plain shop as it was", () => {
    expect(ask("GET /v1/me", {}).status).toBe(404);
    expect(ask(form(CODE), {}).status).toBe(404);
  });

  it("lists and documents the OAuth endpoints", () => {
    const lines = endpoints(O).filter((e) => e.path.startsWith("/oauth") || e.path.startsWith("/v1/me")).map((e) => `${e.method} ${e.path}`);
    expect(lines).toEqual(["POST /oauth/token", "GET /v1/me", "PATCH /v1/me", "GET /v1/me/orders"]);
    for (const e of endpoints(O)) expect(matchRoute(e.path.replace("{id}", "1"), O)?.methods, `${e.method} ${e.path}`).toContain(e.method);
    const doc = openApiDocument(O) as { paths: Record<string, Record<string, { security?: unknown; responses: Record<string, unknown> }>>; components: { securitySchemes: Record<string, { flows?: Record<string, { tokenUrl: string }> }> } };
    expect(Object.keys(doc.components.securitySchemes.oauth2!.flows!)).toEqual(["authorizationCode", "clientCredentials"]);
    expect(doc.paths["/v1/me/orders"]!.get!.security).toEqual([{ oauth2: ["orders:read"] }]);
    expect(doc.paths["/oauth/token"]!.post!.responses.default).toEqual({ description: "An OAuth error (RFC 6749 §5.2).", content: { "application/json": { schema: { $ref: "#/components/schemas/OAuthError" } } } });
  });
});
