import type { HttpResponse } from "./http";

/** The reason phrase sent with each status the shop uses. */
export const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved Permanently",
  302: "Found",
  304: "Not Modified",
  307: "Temporary Redirect",
  308: "Permanent Redirect",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  406: "Not Acceptable",
  409: "Conflict",
  410: "Gone",
  412: "Precondition Failed",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  428: "Precondition Required",
  429: "Too Many Requests",
  500: "Internal Server Error",
  501: "Not Implemented",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

export const reply = (status: number, contentType: string, body: string, extra: [string, string][] = []): HttpResponse => ({
  status,
  statusText: STATUS_TEXT[status] ?? "",
  headers: [["Content-Type", contentType], ...extra],
  body,
});
export const json = (status: number, value: unknown, extra: [string, string][] = []) => reply(status, "application/json", JSON.stringify(value), extra);
/** RFC 9457 problem details: what went wrong, in a sentence. */
export const problem = (status: number, detail: string, extra: [string, string][] = [], members: Record<string, unknown> = {}) =>
  reply(status, "application/problem+json", JSON.stringify({ type: "about:blank", title: STATUS_TEXT[status] ?? "Error", status, detail, ...members }), extra);

