import { sha256, utf8 } from "./crypto";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { json, problem } from "./reply";
import { dayOf, isoTime, nextMidnight } from "./time";
import type { Route } from "./shop";

interface ApiKey {
  id: number;
  app: string;
  key: string;
  quota: number;
  created: string;
  revoked: string | null;
}

/** The keys a fresh shop has issued: the storefront's server, Kabir's test script, and an old storefront key revoked after it leaked. */
const SEED: ApiKey[] = [
  { id: 1, app: "Tintelix storefront server", key: "tx_live_9f2c4e7a1b", quota: 10000, created: "2026-03-04", revoked: null },
  { id: 2, app: "Kabir's test script", key: "tx_test_5d81c3", quota: 5, created: "2026-10-30", revoked: null },
  { id: 3, app: "Tintelix storefront server", key: "tx_live_2b6d0e44f8", quota: 10000, created: "2025-11-12", revoked: "2026-10-28" },
];


const CHALLENGE: [string, string] = ["WWW-Authenticate", 'ApiKey realm="shop", header="X-API-Key"'];
const refuse = (detail: string) => problem(401, detail, [CHALLENGE]);
const shown = (k: ApiKey) => ({ id: k.id, app: k.app, ends_with: k.key.slice(-4), created: k.created, revoked: k.revoked });

export interface KeyRing {
  /** Checks a request's key, then the rate limit if given, then counts it against the quota; a refusal is the reply to send instead. */
  check(req: HttpRequest, limit?: (key: string) => HttpResponse | null): HttpResponse | null;
  /** /v1/keys and friends, answering for the key that passed the last check. */
  routes: Route[];
}

/** One shop's keys and today's counts. A key in the URL, a missing or unknown key, a revoked one or a used-up quota is refused before routing. */
export function keyRing(today: string, now: () => number): KeyRing {
  const keys = SEED.map((k) => ({ ...k }));
  const used = new Map<number, number>();
  let day = dayOf(now());
  /** Quotas are per UTC day: a wait past midnight starts the counts again. */
  const freshDay = () => {
    if (dayOf(now()) !== day) {
      day = dayOf(now());
      used.clear();
    }
  };
  let caller = keys[0]!;
  let nextId = keys.length + 1;

  const check = (req: HttpRequest, limit?: (key: string) => HttpResponse | null): HttpResponse | null => {
    if (req.query.some(([k]) => k === "api_key" || k === "key")) return refuse("Send the key in the X-API-Key header, not the URL: URLs are saved in logs and browser history.");
    const given = header(req.headers, "X-API-Key");
    if (given === undefined) return refuse("Send your app's API key in the X-API-Key header.");
    const key = keys.find((k) => k.key === given);
    if (!key) return refuse("That API key isn't one the shop issued. Check you copied all of it.");
    if (key.revoked) return refuse(`That API key was revoked on ${key.revoked}. Use the key that replaced it.`);
    const slowed = limit?.(key.key);
    if (slowed) return slowed;
    freshDay();
    const count = used.get(key.id) ?? 0;
    if (count >= key.quota)
      return problem(429, `This key has used all ${key.quota} of today's requests. The quota resets at midnight UTC.`, [["Retry-After", String(nextMidnight(now()) - now())]]);
    used.set(key.id, count + 1);
    caller = key;
    return null;
  };

  const routes: Route[] = [
    {
      template: "/v1/keys/current",
      pattern: /^\/v1\/keys\/current$/,
      handlers: { GET: () => json(200, { id: caller.id, app: caller.app, quota: caller.quota, used: used.get(caller.id) ?? 0, resets_at: isoTime(nextMidnight(now())) }) },
    },
    {
      template: "/v1/keys",
      pattern: /^\/v1\/keys$/,
      handlers: {
        GET: () => json(200, { data: keys.filter((k) => k.app === caller.app).map(shown), next: null }),
        POST: () => {
          const id = nextId++;
          const hex = [...sha256(utf8(`tintelix-key-${id}`))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 10);
          const key: ApiKey = { id, app: caller.app, key: caller.key.slice(0, 8) + hex, quota: caller.quota, created: today, revoked: null };
          keys.push(key);
          // The whole key is shown once, now; lists only show its last four characters.
          return json(201, { id, app: key.app, key: key.key, ends_with: key.key.slice(-4), created: today, revoked: null }, [["Location", `/v1/keys/${id}`]]);
        },
      },
    },
    {
      template: "/v1/keys/{id}",
      pattern: /^\/v1\/keys\/([^/]+)$/,
      handlers: {
        DELETE: (_, [id]) => {
          const key = keys.find((k) => String(k.id) === id && k.app === caller.app);
          if (!key) return problem(404, `This app has no key with id ${id}.`);
          key.revoked ??= today;
          return { status: 204, statusText: "No Content", headers: [], body: "" };
        },
      },
    },
  ];

  return { check, routes };
}
