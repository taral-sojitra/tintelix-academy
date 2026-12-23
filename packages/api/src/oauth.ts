import { pkceChallenge, readJwt, sha256, signJwt, utf8 } from "./crypto";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { json, problem } from "./reply";
import type { Route } from "./shop";

/** The shop's clock: 10:00 UTC on its fixed day, 2026-11-01. */
export const NOW = 1793527200;

const ISSUER = "https://auth.tintelix.app";
const AUDIENCE = "https://shop.tintelix.app";
/** The sign-in server's signing secret. Only servers hold it; in the sandbox it lives in the page. */
const SECRET = "tintelix-sandbox-signing-key-2026";
const LIFETIME = 3600;
const hex6 = (s: string) => [...sha256(utf8(s)).slice(0, 3)].map((b) => b.toString(16).padStart(2, "0")).join("");
const refreshToken = (generation: number) => `rt_kabir_${hex6(`tintelix-refresh-${generation}`)}`;

/** What Kabir's sign-in left the app holding, and the report job's credentials. Lessons quote these. */
export const OAUTH = {
  code: "QzX4mT8vK2pL",
  clientId: "shop-android",
  redirectUri: "https://shop.tintelix.app/callback",
  verifier: "p7Rk2xVq9mWc4Lz8NtB3yHs6Jd1Fg5Ka0QeU2iToWnE",
  challenge: pkceChallenge("p7Rk2xVq9mWc4Lz8NtB3yHs6Jd1Fg5Ka0QeU2iToWnE"),
  state: "Xy7pQ2",
  scope: "orders:read profile",
  refresh: refreshToken(1),
  jobId: "report-job",
  jobSecret: "cs_report_4e1b9d",
};

interface Claims {
  sub: string;
  client_id: string;
  scope: string;
  jti: string;
  iat?: number;
  exp?: number;
  aud?: string;
}

/** An access token as the sign-in server signs it (RFC 9068's JWT profile), valid for an hour from the shop's clock. */
export function accessToken(claims: Claims, headerOverride: Record<string, unknown> = {}): string {
  const iat = claims.iat ?? NOW;
  return signJwt(
    { alg: "HS256", typ: "at+jwt", kid: "2026-11", ...headerOverride },
    { iss: ISSUER, sub: claims.sub, aud: claims.aud ?? AUDIENCE, client_id: claims.client_id, scope: claims.scope, iat, exp: claims.exp ?? iat + LIFETIME, jti: claims.jti },
    SECRET,
  );
}

const oauthError = (error: string, description: string) => json(400, { error, error_description: description }, [["Cache-Control", "no-store"]]);
const missing = (form: URLSearchParams, names: string[]) => {
  const gone = names.filter((n) => !form.get(n));
  return gone.length ? oauthError("invalid_request", `The token request is missing ${gone.join(", ")}.`) : null;
};

const CHALLENGE = 'Bearer realm="shop"';
const invalid = (why: string) => problem(401, `${why}.`, [["WWW-Authenticate", `${CHALLENGE}, error="invalid_token", error_description="${why}"`]]);
const signIn = (detail: string) => problem(401, detail, [["WWW-Authenticate", CHALLENGE]]);

export interface OAuthServer {
  /** POST /oauth/token. */
  routes: Route[];
  /** Checks a request's bearer token for a scope: the token's subject, or the reply to send instead (RFC 6750). */
  verify(req: HttpRequest, scope: string): { ok: true; sub: string } | { ok: false; res: HttpResponse };
}

/** One shop's sign-in server: a single-use code, a rotating refresh token, and the report job's client secret. */
export function oauthServer(): OAuthServer {
  let codeUsed = false;
  let generation = 1;
  let jobTokens = 0;
  const pair = (jti: string) => ({
    access_token: accessToken({ sub: "3", client_id: OAUTH.clientId, scope: OAUTH.scope, jti }),
    token_type: "Bearer",
    expires_in: LIFETIME,
    refresh_token: refreshToken(generation),
    scope: OAUTH.scope,
  });

  const token = (req: HttpRequest): HttpResponse => {
    if (!/^application\/x-www-form-urlencoded\b/i.test(header(req.headers, "Content-Type") ?? ""))
      return oauthError("invalid_request", "Send the form as application/x-www-form-urlencoded, like grant_type=authorization_code&code=…");
    const form = new URLSearchParams(req.body);
    const grant = form.get("grant_type");
    const ok = (value: object) => json(200, value, [["Cache-Control", "no-store"]]);
    if (!grant) return oauthError("invalid_request", "Send grant_type: authorization_code, refresh_token or client_credentials.");
    if (grant === "authorization_code") {
      const gap = missing(form, ["code", "redirect_uri", "client_id", "code_verifier"]);
      if (gap) return gap;
      if (form.get("client_id") !== OAUTH.clientId) return oauthError("invalid_client", `No client is registered as ${form.get("client_id")}.`);
      if (form.get("code") !== OAUTH.code || codeUsed) return oauthError("invalid_grant", "That code isn't valid. Codes work once, for the client they were issued to.");
      if (form.get("redirect_uri") !== OAUTH.redirectUri) return oauthError("invalid_grant", "redirect_uri must be the one sent to /authorize.");
      if (pkceChallenge(form.get("code_verifier")!) !== OAUTH.challenge) return oauthError("invalid_grant", "code_verifier doesn't match the code_challenge sent to /authorize.");
      codeUsed = true;
      return ok(pair(`kabir-${generation}`));
    }
    if (grant === "refresh_token") {
      const gap = missing(form, ["refresh_token", "client_id"]);
      if (gap) return gap;
      if (form.get("client_id") !== OAUTH.clientId) return oauthError("invalid_client", `No client is registered as ${form.get("client_id")}.`);
      if (form.get("refresh_token") !== refreshToken(generation)) return oauthError("invalid_grant", "That refresh token isn't valid: each one works once.");
      generation++;
      return ok(pair(`kabir-${generation}`));
    }
    if (grant === "client_credentials") {
      const gap = missing(form, ["client_id", "client_secret"]);
      if (gap) return gap;
      if (form.get("client_id") !== OAUTH.jobId || form.get("client_secret") !== OAUTH.jobSecret) return oauthError("invalid_client", "The client_id and client_secret don't match.");
      jobTokens++;
      return ok({ access_token: accessToken({ sub: OAUTH.jobId, client_id: OAUTH.jobId, scope: "reports:read", jti: `job-${jobTokens}` }), token_type: "Bearer", expires_in: LIFETIME, scope: "reports:read" });
    }
    return json(400, { error: "unsupported_grant_type", error_description: "The shop's token endpoint takes authorization_code, refresh_token or client_credentials." }, [["Cache-Control", "no-store"]]);
  };

  const verify: OAuthServer["verify"] = (req, scope) => {
    if (req.query.some(([k]) => k === "access_token")) return { ok: false, res: signIn("Send the token in the Authorization header, not the URL: URLs are saved in logs and browser history.") };
    const auth = header(req.headers, "Authorization");
    if (auth === undefined) return { ok: false, res: signIn("Send an access token: Authorization: Bearer <token>.") };
    const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
    if (!m) return { ok: false, res: signIn("Write the scheme before the token: Authorization: Bearer <token>.") };
    const read = readJwt(m[1]!, SECRET);
    if (!read.ok) return { ok: false, res: invalid({ shape: "The token isn't a JWT", alg: "The token isn't signed with HS256", signature: "The signature doesn't match" }[read.why]) };
    const { header: h, payload: p } = read;
    if (h.typ !== "at+jwt") return { ok: false, res: invalid("The token isn't an access token") };
    if (p.iss !== ISSUER || p.aud !== AUDIENCE) return { ok: false, res: invalid("The token is for another API") };
    if (typeof p.exp !== "number" || p.exp <= NOW) return { ok: false, res: invalid("The access token expired") };
    const scopes = typeof p.scope === "string" ? p.scope.split(" ") : [];
    if (!scopes.includes(scope))
      return {
        ok: false,
        res: problem(403, `This token's scope is ${scopes.join(" ") || "empty"}. This needs ${scope}.`, [["WWW-Authenticate", `${CHALLENGE}, error="insufficient_scope", scope="${scope}"`]]),
      };
    return { ok: true, sub: String(p.sub) };
  };

  return { routes: [{ template: "/oauth/token", pattern: /^\/oauth\/token$/, handlers: { POST: token } }], verify };
}
