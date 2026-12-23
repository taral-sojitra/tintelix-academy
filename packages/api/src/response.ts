import type { HttpResponse } from "./http";
import { STATUS_TEXT } from "./reply";

/**
 * A reply written out as it travels: the status line, headers, a blank line, then the body. For exchanges a lesson
 * shows from a recording, like a sign-in server's redirect, which the sandbox can't run.
 */
export function parseResponse(text: string): { ok: true; response: HttpResponse } | { ok: false; message: string } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const m = /^HTTP\/(?:1\.[01]|2|3) (\d{3})(?: (.*))?$/.exec(lines[0]!.trim());
  if (!m) return { ok: false, message: "A reply starts with its status line, like HTTP/1.1 302 Found." };
  const status = Number(m[1]);
  const headers: [string, string][] = [];
  let i = 1;
  for (; i < lines.length && lines[i]!.trim() !== ""; i++) {
    const h = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*(.*?)[ \t]*$/.exec(lines[i]!);
    if (!h) return { ok: false, message: `Line ${i + 1} isn't a header: write Name: value.` };
    headers.push([h[1]!, h[2]!]);
  }
  return { ok: true, response: { status, statusText: m[2]?.trim() || STATUS_TEXT[status] || "", headers, body: lines.slice(i + 1).join("\n").replace(/\s+$/, "") } };
}
