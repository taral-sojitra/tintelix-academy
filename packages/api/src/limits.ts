import type { HttpResponse } from "./http";
import { problem } from "./reply";

const LIMIT = 5;
const WINDOW = 10;
/** The policy in draft-ietf-httpapi-ratelimit-headers-12's syntax: 5 requests a 10-second window. */
const POLICY: [string, string] = ["RateLimit-Policy", `"burst";q=${LIMIT};w=${WINDOW}`];

export interface Limiter {
  /** Counts a request for a client: the headers its reply carries, or the 429 to send instead (which isn't counted). */
  take(client: string, who: string): { ok: true; headers: [string, string][] } | { ok: false; res: HttpResponse };
}

/** A fixed-window limit: 5 requests per client in each 10-second window of the shop's clock. */
export function limiter(now: () => number): Limiter {
  let start = -1;
  const counts = new Map<string, number>();
  return {
    take(client, who) {
      const t = now();
      const window = Math.floor(t / WINDOW) * WINDOW;
      if (window !== start) {
        start = window;
        counts.clear();
      }
      const left = window + WINDOW - t;
      const n = counts.get(client) ?? 0;
      if (n >= LIMIT)
        return {
          ok: false,
          res: problem(429, `Slow down: ${who} may make ${LIMIT} requests every ${WINDOW} seconds. Try again in ${left} second${left === 1 ? "" : "s"}.`, [
            ["Retry-After", String(left)],
            POLICY,
            ["RateLimit", `"burst";a=0;w=${left}`],
          ]),
        };
      counts.set(client, n + 1);
      return { ok: true, headers: [POLICY, ["RateLimit", `"burst";a=${LIMIT - n - 1};w=${left}`]] };
    },
  };
}
