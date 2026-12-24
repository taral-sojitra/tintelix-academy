import type { ApiTask } from "@tintelix/schema";
import { bodyDiff, sameBody, type DiffLine } from "./diff";

export { bodyDiff, type DiffLine } from "./diff";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { endpoints, type Endpoint } from "./reference";
import { createShop, decodedSegment, matchRoute, type Shop, type ShopOptions } from "./shop";

/** How a request reaches a shop: straight to it in tests, through the browser's fetch on the page. */
export type Send = (shop: Shop, req: HttpRequest) => Promise<HttpResponse>;
export const direct: Send = async (shop, req) => shop.handle(req);

export interface Exchange {
  request: HttpRequest;
  response: HttpResponse;
}

export type ApiFeedback =
  | { ok: true }
  | { ok: false; kind: "parse" | "method" | "path" | "header" | "status" | "reply-header" | "body" | "after"; message: string; diff?: DiffLine[] };

export interface ApiChecked {
  feedback: ApiFeedback;
  /** The learner's requests and the shop's replies, in order. */
  exchanges: Exchange[];
}

/** Requests sent in order, each waiting for the last. */
export async function sendAll(shop: Shop, requests: HttpRequest[], send: Send = direct): Promise<Exchange[]> {
  const out: Exchange[] = [];
  for (const request of requests) {
    if (request.wait) shop.wait?.(request.wait);
    out.push({ request, response: await send(shop, request) });
  }
  return out;
}

/** What the shop said went wrong: an RFC 9457 detail, a Connect error's message, or a GraphQL response's first error. */
export function problemDetail(res: HttpResponse): string | undefined {
  try {
    const b = JSON.parse(res.body) as { detail?: unknown; code?: unknown; message?: unknown; errors?: { message?: unknown }[] };
    const said = typeof b.detail === "string" ? b.detail : typeof b.code === "string" ? b.message : Array.isArray(b.errors) ? b.errors[0]?.message : undefined;
    return typeof said === "string" ? said : undefined;
  } catch {
    return undefined;
  }
}

/** The first named reply header whose value differs from the solution's, said plainly; null when they all match. */
export function compareHeaders(names: string[], want: HttpResponse, got: HttpResponse): string | null {
  for (const name of names) {
    const w = header(want.headers, name);
    const g = header(got.headers, name);
    if (w === g) continue;
    return g === undefined ? `The reply has no ${name} header; it should be ${w}.` : `The reply's ${name} header is ${g}; it should be ${w ?? "absent"}.`;
  }
  return null;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const SAFE = new Set(["GET", "HEAD", "QUERY"]);

/**
 * The exchange a task judges: the last one, unless the solution ends with a write and the learner followed theirs with
 * reads to check it (lesson 2 teaches that habit). Then it's the learner's last write; `verify` checks what it changed.
 */
function judged(exchanges: Exchange[], solution: HttpRequest): Exchange {
  const last = exchanges.at(-1)!;
  if (SAFE.has(solution.method) || !SAFE.has(last.request.method)) return last;
  return exchanges.findLast((x) => !SAFE.has(x.request.method)) ?? last;
}

/**
 * Whether a header the task asks for carries the solution's meaning. Accept compares media types (any case, parameters
 * aside) and If-None-Match compares tags (W/ aside), as sets; any other header need only be there, since a task can't
 * know which value (an idempotency key, say) a learner picks.
 */
function sameValue(name: string, mine: string, theirs: string): boolean {
  const n = name.toLowerCase();
  const items = (v: string) =>
    new Set(
      v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => (n === "accept" ? x.split(";")[0]!.trim().toLowerCase() : x.replace(/^W\//, ""))),
    );
  // A preflight's declarations are the point of a CORS task: the origin and method exactly, the headers as a set in any case.
  if (n === "origin" || n === "access-control-request-method") return mine.trim() === theirs.trim();
  if (n === "access-control-request-headers") {
    const set = (v: string) => [...new Set(v.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))].sort().join(",");
    return set(mine) === set(theirs);
  }
  if (n !== "accept" && n !== "if-none-match") return true;
  const a = items(mine);
  const b = items(theirs);
  return a.size === b.size && [...a].every((x) => b.has(x));
}

const article = (word: string) => (/^[AEIOU]/i.test(word) ? `an ${word}` : `a ${word}`);
const does = (api: Endpoint[], method: string, template: string) => api.find((e) => e.path === template && e.method === (method === "HEAD" ? "GET" : method))?.does;
const parsed = (text: string, what: string) => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(`${what} doesn't parse: line ${p.line}: ${p.message}`);
  return p.requests;
};

/**
 * Checks a learner's request against the task's solution. Each goes to a fresh shop, the learner's through `send`; the
 * last replies are compared and the first problem is reported (the APIs design, "Tasks and the checker").
 */
export async function checkApiTask(task: ApiTask, input: string, send: Send = direct, options?: ShopOptions): Promise<ApiChecked> {
  const mine = parseRequests(input);
  if (!mine.ok) return { feedback: { ok: false, kind: "parse", message: `Line ${mine.line}: ${mine.message}` }, exchanges: [] };
  const learnerShop = createShop(options);
  const solutionShop = createShop(options);
  const api = endpoints(options);
  const exchanges = await sendAll(learnerShop, mine.requests, send);
  const want = (await sendAll(solutionShop, parsed(task.solution, `task ${task.id}'s solution`))).at(-1)!;
  const got = judged(exchanges, want.request);
  const done = (feedback: ApiFeedback): ApiChecked => ({ feedback, exchanges });
  const no = (kind: Exclude<ApiFeedback, { ok: true }>["kind"], message: string, diff?: DiffLine[]) => done({ ok: false, kind, message, ...(diff ? { diff } : {}) });

  // {id} copied from the endpoint list: say what it stands for before anything else.
  const written = decodedSegment(got.request.path);
  const placeholder = /\{[^}/]*\}/.exec(written);
  if (placeholder) return no("path", `${placeholder[0]} in the endpoint list stands for an id: put a real one in its place, like ${written.replace(/\{[^}/]*\}/g, "3")}.`);
  const myRoute = matchRoute(got.request.path, options);
  const theirRoute = matchRoute(want.request.path, options)!;
  if (!myRoute) return no("path", `The shop answered ${got.response.status}: ${problemDetail(got.response) ?? "it has no such path."} Its endpoints are listed under Shop API.`);
  if (myRoute.template !== theirRoute.template) {
    const mine = myRoute.methods.includes(got.request.method) ? does(api, got.request.method, myRoute.template) : undefined;
    const went = mine ? `, which ${mine}` : myRoute.methods.includes(got.request.method) ? "" : `, which only takes ${list(myRoute.methods)}`;
    return no("path", `Your request went to ${got.request.method} ${myRoute.template}${went}. This task needs the endpoint that ${does(api, want.request.method, theirRoute.template) ?? "the task describes"}.`);
  }
  if (got.request.method !== want.request.method) return no("method", `This task needs ${article(want.request.method)}; your request sent ${got.request.method}.`);
  for (const name of task.sends ?? []) {
    const mine = header(got.request.headers, name);
    if (mine === undefined) return no("header", `Your request has no ${name} header.`);
    const theirs = header(want.request.headers, name);
    if (theirs !== undefined && !sameValue(name, mine, theirs)) return no("header", `Your request's ${name} header is ${mine}, which isn't what this task asks for.`);
  }

  if (got.response.status !== want.response.status) {
    const detail = problemDetail(got.response);
    const lacking = want.request.headers.find(([name]) => header(got.request.headers, name) === undefined)?.[0];
    return no(
      "status",
      `The shop answered ${got.response.status} ${got.response.statusText}; the task's request gets ${want.response.status} ${want.response.statusText}.` +
        (detail ? ` It said: ${detail}` : "") +
        (lacking ? ` Your request has no ${lacking} header, and the task's request sends one.` : ""),
    );
  }
  // A 304 has no body to compare, so its ETag is what says which thing it's about.
  const replyHeader = compareHeaders([...(task.headers ?? []), ...(want.response.status === 304 ? ["ETag"] : [])], want.response, got.response);
  if (replyHeader) return no("reply-header", replyHeader);
  if (!sameBody(want.response.body, got.response.body))
    return no("body", "The reply isn't the one the task wants: lines marked − should come back, lines marked + came back instead.", bodyDiff(want.response.body, got.response.body));

  if (task.verify) {
    const check = parsed(task.verify, `task ${task.id}'s verify`);
    const after = (await sendAll(learnerShop, check)).at(-1)!;
    const expected = (await sendAll(solutionShop, check)).at(-1)!;
    if (after.response.status !== expected.response.status || !sameBody(expected.response.body, after.response.body))
      return no(
        "after",
        `The reply looks right, but the shop isn't the same afterwards: ${after.request.method} ${after.request.target} gets a different answer.`,
        bodyDiff(expected.response.body, after.response.body),
      );
  }
  return done({ ok: true });
}
