/** One HTTP request, as a learner or a lesson wrote it. */
export interface HttpRequest {
  method: string;
  /** The path and query as written, without the shop API's base: "/v1/products?category=Books". */
  target: string;
  /** The path alone, with no trailing slash ("/" stays "/"). */
  path: string;
  /** The query string's pairs, decoded the way a server decodes them. */
  query: [string, string][];
  headers: [string, string][];
  body: string;
  /** The line the request starts on, counted from 1 through the whole text. */
  line: number;
  /** Seconds the shop's clock moves on before this request, from a `### wait 10s` line above it. */
  wait?: number;
}

/** One HTTP reply, as the mock shop sends it. */
export interface HttpResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
}

/** A header's value by name, matched without regard to case; the first one wins. */
export function header(list: [string, string][], name: string): string | undefined {
  const n = name.toLowerCase();
  return list.find(([k]) => k.toLowerCase() === n)?.[1];
}

/** The base every shop API path lives under on this site. */
export const SANDBOX_BASE = "/sandbox/api";
