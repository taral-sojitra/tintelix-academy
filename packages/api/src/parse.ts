import { SANDBOX_BASE, type HttpRequest } from "./http";

export type Parsed = { ok: true; requests: HttpRequest[] } | { ok: false; line: number; message: string };

/** The most requests one run may send. */
export const MAX_REQUESTS = 20;

const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const HEADER = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*(.*?)[ \t]*$/;
const SEPARATOR = /^###/;
const MAX_WAIT = 7 * 86400;
const UNITS: Record<string, number> = { s: 1, m: 60, h: 3600 };
const COMMENT = /^\s*(#|\/\/)/;
const BLANK = /^\s*$/;
/** Request headers the Fetch standard keeps for the browser: set by hand, they're silently dropped. */
const BROWSER_HEADERS = new Set(
  "accept-charset accept-encoding connection content-length cookie cookie2 date dnt expect host keep-alive referer set-cookie te trailer transfer-encoding upgrade via".split(" "),
);
/**
 * The headers a browser writes for CORS. A page can't send them either, but the CORS lesson has to show them, so they
 * parse, and the sandbox answers such a request inside the page, as the shop would see it arrive from another site.
 */
const CORS_REQUEST_HEADERS = new Set(["origin", "access-control-request-method", "access-control-request-headers"]);
/** Whether a request carries headers only a browser writes, so `fetch` can't send it. */
export const builtByBrowser = (req: HttpRequest) => req.headers.some(([k]) => CORS_REQUEST_HEADERS.has(k.toLowerCase()));
const setByBrowser = (name: string) => {
  const n = name.toLowerCase();
  return BROWSER_HEADERS.has(n) || n.startsWith("proxy-") || n.startsWith("sec-");
};
/** Methods the Fetch standard forbids: a browser throws rather than send them. */
const FORBIDDEN = new Set(["CONNECT", "TRACE", "TRACK"]);

type Fail = { ok: false; line: number; message: string };
const fail = (line: number, message: string): Fail => ({ ok: false, line, message });

/**
 * The shop's own path for a request target, resolved the way the browser's URL parser resolves it (dot segments,
 * backslashes, percent-encoding; the #fragment dropped), so the page's fetch and Node read the same path. A full URL or
 * the sandbox base is cut away, and .. can't climb above the shop API.
 */
function splitTarget(raw: string): { target: string; path: string; search: string } | null {
  if (!/^https?:\/\//i.test(raw) && !raw.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw, "http://shop.invalid");
  } catch {
    return null;
  }
  let pathname = url.pathname;
  if (pathname === SANDBOX_BASE || pathname.startsWith(`${SANDBOX_BASE}/`)) pathname = pathname.slice(SANDBOX_BASE.length) || "/";
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
  return { target: pathname + url.search, path, search: url.search };
}

/** One request out of its lines; `first` is the 1-based number of lines[0]. */
function parseOne(lines: string[], first: number): HttpRequest | Fail | null {
  let i = 0;
  while (i < lines.length && (BLANK.test(lines[i]!) || COMMENT.test(lines[i]!))) i++;
  if (i === lines.length) return null;
  const line = first + i;
  const words = lines[i]!.trim().split(/\s+/);
  const shape = "The first line is a method, a space and a path, like GET /v1/products.";
  if (words.length === 3 && /^HTTP\//i.test(words[2]!) && !/^HTTP\/(1\.1|2|3)$/.test(words[2]!)) return fail(line, "Use HTTP/1.1, HTTP/2 or HTTP/3 after the path, or leave the version off.");
  const isVersion = (w: string) => /^HTTP\//i.test(w);
  if (words.length >= 3 && !(words.length === 3 && isVersion(words[2]!)) && /^(\/|https?:\/\/)/i.test(words[1]!))
    return fail(line, "The path ends at the first space. Write a space inside it as %20, like ?q=water%20bottle.");
  if (words.length < 2 || words.length > 3 || (words.length === 3 && !/^HTTP\/(1\.1|2|3)$/.test(words[2]!) && !isVersion(words[2]!))) return fail(line, shape);
  const [method, rawTarget] = words as [string, string];
  if (/^[A-Za-z]+$/.test(method) && method !== method.toUpperCase()) return fail(line, `Methods are written in capitals: ${method.toUpperCase()}, not ${method}.`);
  if (!TOKEN.test(method)) return fail(line, `${method} isn't a method. Start with one, like GET or POST.`);
  if (FORBIDDEN.has(method)) return fail(line, `Browsers won't send ${method}, so this sandbox can't either.`);
  const target = splitTarget(rawTarget);
  if (!target) return fail(line, "The path starts with /, like /v1/products.");

  const headers: [string, string][] = [];
  i++;
  for (; i < lines.length; i++) {
    const text = lines[i]!;
    if (BLANK.test(text)) break;
    if (COMMENT.test(text)) continue;
    const m = HEADER.exec(text);
    if (!m) return fail(first + i, "This line isn't a header: a header is a name, a colon and a value, like Content-Type: application/json. Leave a blank line before the body.");
    if (setByBrowser(m[1]!)) return fail(first + i, `Browsers set ${m[1]} themselves, so they won't send yours: leave it out.`);
    const value = m[2]!;
    const odd = /[^\t\x20-\x7e]/.exec(value);
    if (odd) return fail(first + i, `Header values here are plain ASCII: browsers won't send ${odd[0]} in a header.`);
    headers.push([m[1]!, value]);
  }
  const rest = lines.slice(i + 1);
  const start = rest.findIndex((l) => !BLANK.test(l));
  const body = start < 0 ? "" : rest.slice(start).join("\n").replace(/\s+$/, "");
  if (body && (method === "GET" || method === "HEAD"))
    return fail(first + i + 1 + start, `A ${method} request can't carry a body here: browsers won't send one. Put the values in the query string, or use QUERY.`);
  return { method, target: target.target, path: target.path, query: [...new URLSearchParams(target.search)], headers, body, line };
}

/** Requests written as plain HTTP, `.http` file style: a request line, headers, a blank line, a body; `###` starts the next. */
export function parseRequests(text: string): Parsed {
  const lines = text.split(/\r?\n/);
  const requests: HttpRequest[] = [];
  let from = 0;
  let wait: number | undefined;
  for (let k = 0; k <= lines.length; k++) {
    if (k < lines.length && !SEPARATOR.test(lines[k]!)) continue;
    const got = parseOne(lines.slice(from, k), from + 1);
    from = k + 1;
    if (got && "ok" in got) return got;
    if (got) {
      if (requests.length === MAX_REQUESTS) return fail(got.line, `Send at most ${MAX_REQUESTS} requests at a time.`);
      requests.push(wait === undefined ? got : { ...got, wait });
    }
    // `### wait 10s` lets the shop's clock move on before the next request; other text after ### is a name, and ignored.
    const rest = k < lines.length ? lines[k]!.replace(SEPARATOR, "").trim() : "";
    wait = undefined;
    // "wait" followed by anything but a letter is a wait ("wait10s" too); "waiting room" stays a name.
    if (/^wait(?![a-z])/i.test(rest)) {
      const m = /^wait\s*(\d+)\s*([smh])$/i.exec(rest);
      const seconds = m ? Number(m[1]) * UNITS[m[2]!.toLowerCase()]! : 0;
      if (seconds < 1 || seconds > MAX_WAIT) return fail(k + 1, "Write a wait as ### wait 10s, with s, m or h, up to 7 days.");
      wait = seconds;
    }
  }
  if (!requests.length) return fail(1, "Write a request: a method and a path, like GET /v1/products.");
  return { ok: true, requests };
}

/** A request rebuilt from what a browser sent: its method, full URL, headers and body. */
export function requestFromParts(method: string, url: string, headers: [string, string][], body: string): HttpRequest {
  const t = splitTarget(url) ?? { target: "/", path: "/", search: "" };
  return { method, target: t.target, path: t.path, query: [...new URLSearchParams(t.search)], headers, body, line: 1 };
}
