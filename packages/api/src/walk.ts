import type { ApiStep } from "@tintelix/schema";
import { direct, sendAll, type Exchange, type Send } from "./check";
import { header, SANDBOX_BASE, type HttpRequest, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { parseResponse } from "./response";
import { createShop, type ShopOptions } from "./shop";

export type ApiStepRun =
  | { kind: "none" }
  | { kind: "parse"; line: number; message: string }
  | { kind: "sent"; exchanges: Exchange[] }
  | { kind: "recorded"; request: string; response: HttpResponse };

/** A walkthrough step's requests, sent in order to a fresh shop (the lesson's kind); a concept step sends nothing. */
export async function runApiStep(step: ApiStep, send: Send = direct, options?: ShopOptions): Promise<ApiStepRun> {
  if (step.recorded) {
    const r = parseResponse(step.recorded.response);
    return r.ok ? { kind: "recorded", request: step.recorded.request, response: r.response } : { kind: "parse", line: 1, message: r.message };
  }
  if (!step.request) return { kind: "none" };
  const p = parseRequests(step.request);
  if (!p.ok) return { kind: "parse", line: p.line, message: p.message };
  return { kind: "sent", exchanges: await sendAll(createShop(options), p.requests, send) };
}

const parsed = (body: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: JSON.parse(body) };
  } catch {
    return { ok: false };
  }
};

/** The value at an RFC 6901 pointer in a JSON body. */
export function jsonAt(body: string, pointer: string): { found: boolean; value?: unknown } {
  const p = parsed(body);
  if (!p.ok) return { found: false };
  let at: unknown = p.value;
  if (pointer === "") return { found: true, value: at };
  for (const raw of pointer.slice(1).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(at)) {
      if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= at.length) return { found: false };
      at = at[Number(key)];
    } else if (typeof at === "object" && at !== null && Object.hasOwn(at, key)) at = (at as Record<string, unknown>)[key];
    else return { found: false };
  }
  return { found: true, value: at };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** How many items a list reply holds in its `data`, or null when it isn't a list. */
export function itemCount(body: string): number | null {
  const p = parsed(body);
  return p.ok && isObject(p.value) && Array.isArray(p.value.data) ? p.value.data.length : null;
}

/** A reply as rows for the App panel: a list's `data` items, or the object itself; nested values as JSON text. */
export function appRows(body: string): { columns: string[]; rows: unknown[][] } | null {
  const p = parsed(body);
  if (!p.ok || !isObject(p.value)) return null;
  const items = (Array.isArray(p.value.data) ? p.value.data : [p.value]).filter(isObject);
  const columns = [...new Set(items.flatMap((o) => Object.keys(o)))];
  const cell = (v: unknown) => (v === undefined ? null : typeof v === "object" && v !== null ? JSON.stringify(v) : v);
  return { columns, rows: items.map((o) => columns.map((c) => cell(o[c]))) };
}

/** A request as the browser sends it: the real path under the sandbox, HTTP/1.1, Host when known, headers and body. */
export function formatRequest(req: HttpRequest, host?: string): string {
  const head = [`${req.method} ${SANDBOX_BASE}${req.target} HTTP/1.1`, ...(host ? [`Host: ${host}`] : []), ...req.headers.map(([k, v]) => `${k}: ${v}`)];
  return req.body ? `${head.join("\n")}\n\n${req.body}` : head.join("\n");
}

/** Each claim about a reply's headers that the reply doesn't bear out, in words; names match in any case. */
export function headerClaims(reply: HttpResponse, claims: Record<string, string>): string[] {
  return Object.entries(claims).flatMap(([name, want]) => {
    const got = header(reply.headers, name);
    if (got === undefined) return [`the reply has no ${name} header (it should be ${want})`];
    return got === want ? [] : [`the reply's ${name} is ${got}, not ${want}`];
  });
}
