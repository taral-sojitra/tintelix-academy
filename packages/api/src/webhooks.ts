import { jsonBody } from "./customers";
import { b64, fromB64, hmacSha256, sha256, utf8 } from "./crypto";
import type { HttpRequest, HttpResponse } from "./http";
import { json, problem } from "./reply";
import type { Route } from "./shop";
import { isoTime } from "./time";

/**
 * Webhooks as the Standard Webhooks spec (standardwebhooks.com) describes them: each event becomes one message with a
 * msg_ id, sent as a signed POST to every endpoint that asked for that event, and retried on a schedule until an
 * endpoint answers 2xx. The receivers are pretend ones at hooks.example, each behaving one way, so a learner can watch
 * a delivery succeed, fail, time out and recover. Tries are made lazily, as the shop's clock passes each one.
 */

export const WEBHOOK_EVENTS = ["customer.created", "payment.captured"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Seconds before each try, counted from the end of the try before: the spec's example schedule. */
export const RETRY_DELAYS = [0, 5, 300, 1800, 7200, 18000, 36000, 50400, 72000, 86400];
const TIMEOUT_MS = 15000;
const HOST = "https://hooks.example/";
const EXAMPLE = '{"url": "https://hooks.example/shipping", "events": ["payment.captured"]}';

interface Attempt {
  at: string;
  status: number | null;
  ms: number;
  error?: string;
}
interface Reply {
  status: number | null;
  ms: number;
  error?: string;
}

/** The practice receivers: what each answers on its nth try (counting from 0). */
function receive(url: string, n: number): Reply {
  switch (new URL(url).pathname) {
    case "/shipping":
      return { status: 200, ms: 120 };
    case "/down":
      return { status: 503, ms: 40 };
    case "/slow":
      // It would answer after 20 seconds; the shop stops waiting at 15.
      return { status: null, ms: TIMEOUT_MS, error: "No reply within 15 seconds: the shop stopped waiting." };
    case "/flaky":
      return n < 2 ? { status: 503, ms: 40 } : { status: 200, ms: 95 };
    default:
      return { status: 404, ms: 30 };
  }
}

/** The webhook-signature value: v1, then base64 HMAC-SHA256 of "id.timestamp.body", keyed by the secret's bytes. */
export function signWebhook(secret: string, id: string, timestamp: number, body: string): string {
  const key = fromB64(secret.replace(/^whsec_/, "")) ?? utf8(secret);
  return `v1,${b64(hmacSha256(key, utf8(`${id}.${timestamp}.${body}`)))}`;
}

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** A message id shaped like Standard Webhooks' examples (msg_ and 27 characters), the same in every fresh shop. */
const messageId = (n: number) =>
  `msg_${Array.from(sha256(utf8(`tintelix-message-${n}`)), (b) => BASE62[b % 62])
    .join("")
    .slice(0, 27)}`;

interface Endpoint {
  id: number;
  url: string;
  events: WebhookEvent[];
  secret: string;
  created: string;
}
interface Message {
  id: string;
  event: WebhookEvent;
  at: number;
  body: string;
  /** The endpoints that asked for this event when it happened. */
  to: number[];
}

export interface Webhooks {
  emit(event: WebhookEvent, data: unknown): void;
  routes(): Route[];
}

export function webhooks(now: () => number): Webhooks {
  const endpoints: Endpoint[] = [];
  const messages: Message[] = [];

  /** One endpoint's delivery of one message, with every try the clock has reached. */
  const delivery = (m: Message, e: Endpoint) => {
    const attempts: Attempt[] = [];
    let at = m.at;
    let next: number | null = null;
    let delivered = false;
    for (let n = 0; n < RETRY_DELAYS.length; n++) {
      at += RETRY_DELAYS[n]!;
      if (at > now()) {
        next = at;
        break;
      }
      const r = receive(e.url, n);
      attempts.push({ at: isoTime(at), status: r.status, ms: r.ms, ...(r.error ? { error: r.error } : {}) });
      if (r.status !== null && r.status >= 200 && r.status < 300) {
        delivered = true;
        break;
      }
      at += Math.floor(r.ms / 1000);
    }
    // The request the latest try sent: the same id and body each time, with that try's own timestamp and signature.
    const sentAt = Date.parse(attempts.at(-1)!.at) / 1000;
    return {
      id: m.id,
      event: m.event,
      delivered,
      attempts,
      next_attempt: next === null ? null : isoTime(next),
      request: {
        headers: { "content-type": "application/json", "webhook-id": m.id, "webhook-timestamp": String(sentAt), "webhook-signature": signWebhook(e.secret, m.id, sentAt, m.body) },
        body: m.body,
      },
    };
  };

  const register = (req: HttpRequest): HttpResponse => {
    const got = jsonBody(req, EXAMPLE);
    if (!got.ok) return got.res;
    const { url, events } = got.value;
    if (typeof url !== "string" || !url.startsWith(HOST))
      return problem(422, `url must start with ${HOST}: this sandbox delivers only to its practice receivers, /shipping, /down, /slow and /flaky.`);
    if (!Array.isArray(events) || !events.length || !events.every((ev) => (WEBHOOK_EVENTS as readonly unknown[]).includes(ev)))
      return problem(422, `events must list one or more of: ${WEBHOOK_EVENTS.join(", ")}.`);
    const id = endpoints.length + 1;
    // Standard Webhooks secrets are whsec_ and base64 of 24 to 64 random bytes; these are fixed, so every fresh shop matches.
    const secret = `whsec_${b64(sha256(utf8(`tintelix-webhook-${id}`)).slice(0, 24))}`;
    const endpoint: Endpoint = { id, url, events: [...new Set(events as WebhookEvent[])], secret, created: isoTime(now()) };
    endpoints.push(endpoint);
    return json(201, endpoint, [["Location", `/v1/webhooks/${id}`]]);
  };

  return {
    emit(event, data) {
      const to = endpoints.filter((e) => e.events.includes(event)).map((e) => e.id);
      const at = now();
      messages.push({ id: messageId(messages.length + 1), event, at, body: JSON.stringify({ type: event, timestamp: isoTime(at), data }), to });
    },
    routes: (): Route[] => [
      { template: "/v1/webhooks", pattern: /^\/v1\/webhooks$/, handlers: { POST: register } },
      {
        template: "/v1/webhooks/{id}/deliveries",
        pattern: /^\/v1\/webhooks\/([^/]+)\/deliveries$/,
        handlers: {
          GET: (_, [id]) => {
            const e = endpoints.find((x) => String(x.id) === id);
            if (!e) return problem(404, `No webhook endpoint has id ${id}.`);
            return json(200, { data: messages.filter((m) => m.to.includes(e.id)).map((m) => delivery(m, e)), next: null });
          },
        },
      },
    ],
  };
}
