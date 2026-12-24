/**
 * curl 8.5.0 against the APIs subject's shop (captured in this session for its wording). On the server the shop
 * API listens on 127.0.0.1:3000 behind nginx on port 80; https://api.tintelix.app reaches nginx through a load
 * balancer that speaks HTTP/2. Each machine keeps one shop, so what a POST adds stays for later requests.
 */
import { createShop, header, requestFromParts, STATUS_TEXT, type HttpResponse } from "@tintelix/api";
import { sockets } from "../net";
import type { Shell } from "../shell";
import { strftime } from "./time";
import type { Command } from "./types";

const TRY = "curl: try 'curl --help' or 'curl --manual' for more information\n";
const NGINX = "nginx/1.24.0 (Ubuntu)";

/** An HTTP date, as servers write Date. */
const httpDate = (t: number) => strftime("%a, %d %b %Y %H:%M:%S GMT", t);

/** One shop per machine, made the first time something asks it. */
const shops = new WeakMap<Shell, ReturnType<typeof createShop>>();
const shopOf = (sh: Shell) => {
  let s = shops.get(sh);
  if (!s) shops.set(sh, (s = createShop()));
  return s;
};

/** What answers a request: the shop itself, nginx in front of it, the load balancer, or a curl error. */
type Reply = { kind: "http"; version: "1.1" | "2"; status: number; headers: [string, string][]; body: string } | { kind: "error"; code: number; message: string };

const nginxPage = (status: number, text: string, server: string | null) =>
  `<html>\n<head><title>${status} ${text}</title></head>\n<body>\n<center><h1>${status} ${text}</h1></center>\n${server ? `<hr><center>${server}</center>\n` : ""}</body>\n</html>\n`;

/** Whether a service's main process runs on the machine. */
const running = (sh: Shell, unit: string, comm: string) => [...sh.procs.values()].some((p) => p.unit === unit && p.comm === comm && p.ppid === 1);

function send(sh: Shell, url: URL, method: string, headers: [string, string][], body: string): Reply {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  const fail = (code: number, message: string): Reply => ({ kind: "error", code, message });
  const refused = () => fail(7, `Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`);
  const address = sh.resolveHost(host);
  if (!address) return fail(6, `Could not resolve host: ${host}`);
  const target = sh.reach(host);
  if (!target) return fail(28, `Failed to connect to ${host} port ${port} after 130000 ms: Couldn't connect to server`);
  const server = target.shell;
  const path = `${url.pathname}${url.search}`;
  // The public address is the load balancer's: it answers 80 and 443 and passes requests to nginx over HTTP/2.
  const viaBalancer = address === "198.51.100.24" && server.machine === "server";
  const listening = sockets(server).filter((s) => s.state === "LISTEN" && s.localPort === port);
  // A listener on 127.0.0.1 answers only connections to the loopback address.
  const local = address.startsWith("127.");
  const reachable = viaBalancer ? port === 80 || port === 443 : listening.some((s) => s.local === "0.0.0.0" || s.local === "[::]" || (local && (s.local.startsWith("127.") || s.local === "[::1]")));
  if (!reachable) return refused();
  const date = httpDate(server.now);
  const shopReply = () => shopOf(server).handle(requestFromParts(method, path, headers, body));
  const lengthOf = (r: HttpResponse) => (r.status === 204 || r.status === 304 ? null : new TextEncoder().encode(method === "HEAD" ? shopOf(server).handle(requestFromParts("GET", path, headers, body)).body : r.body).length);
  const nginx = (): Reply => {
    if (!running(server, "nginx.service", "nginx")) return refused();
    if (!running(server, "shop-api.service", "node")) {
      const page = nginxPage(502, "Bad Gateway", NGINX);
      return { kind: "http", version: "1.1", status: 502, headers: [["Server", NGINX], ["Date", date], ["Content-Type", "text/html"], ["Content-Length", String(page.length)], ["Connection", "keep-alive"]], body: page };
    }
    const r = shopReply();
    const type = header(r.headers, "Content-Type");
    const length = lengthOf(r);
    return {
      kind: "http",
      version: "1.1",
      status: r.status,
      headers: [["Server", NGINX], ["Date", date], ...(type ? ([["Content-Type", type]] as [string, string][]) : []), ...(length !== null ? ([["Content-Length", String(length)]] as [string, string][]) : []), ["Connection", "keep-alive"], ...r.headers.filter(([k]) => k.toLowerCase() !== "content-type")],
      body: method === "HEAD" ? "" : r.body,
    };
  };
  if (viaBalancer) {
    // HTTP/2 from the balancer: lower-case names, its own date, type and length first, then nginx's server.
    if (!running(server, "nginx.service", "nginx")) {
      const page = nginxPage(502, "Bad Gateway", null);
      return { kind: "http", version: "2", status: 502, headers: [["date", date], ["content-type", "text/html"], ["content-length", String(page.length)], ["server", "awselb/2.0"]], body: page };
    }
    const r = nginx();
    if (r.kind !== "http") return r;
    const get = (k: string) => header(r.headers, k);
    const first: [string, string][] = [["date", date]];
    for (const k of ["content-type", "content-length", "server"]) if (get(k)) first.push([k, get(k)!]);
    const rest = r.headers.filter(([k]) => !["date", "content-type", "content-length", "server", "connection"].includes(k.toLowerCase())).map(([k, v]) => [k.toLowerCase(), v] as [string, string]);
    return { ...r, version: "2", headers: [...first, ...rest] };
  }
  if (port === 3000) {
    const r = shopReply();
    const length = lengthOf(r);
    return { kind: "http", version: "1.1", status: r.status, headers: [...r.headers, ...(length !== null && !header(r.headers, "Content-Length") ? ([["Content-Length", String(length)]] as [string, string][]) : []), ["Date", date], ["Connection", "keep-alive"], ["Keep-Alive", "timeout=5"]], body: method === "HEAD" ? "" : r.body };
  }
  if (port === 80) return nginx();
  if (port === 22) return fail(1, "Received HTTP/0.9 when not allowed");
  if (port === 5432) return fail(52, "Empty reply from server");
  return refused();
}

/** curl's five-character number columns in its progress meter. */
function max5(n: number): string {
  if (n < 100000) return String(n).padStart(5);
  if (n < 10000 * 1024) return `${String(Math.floor(n / 1024)).padStart(4)}k`;
  if (n < 100 * 1024 * 1024) return `${String(Math.floor(n / 1048576)).padStart(2)}.${Math.floor((n % 1048576) / 104858)}M`;
  return `${String(Math.floor(n / 1048576)).padStart(4)}M`;
}

/** The meter's two header lines and the line it ends on; the speeds are fixed figures. */
function meter(down: number, up: number): string {
  const total = down + up;
  const pct = (n: number) => String(n || total === 0 ? 100 : 0).padStart(3);
  const line = `${pct(total)} ${max5(total)}  ${pct(down)} ${max5(down)}  ${up ? "100" : "  0"} ${max5(up)}  ${max5(down * 166)}  ${max5(up * 166)} --:--:-- --:--:-- --:--:-- ${max5(down * 200)}`;
  return `  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n${line}\n`;
}

/** -w's text: %{http_code}, %{size_download}, %{time_total} and the escapes \n \t \r. */
const writeOut = (fmt: string, r: Extract<Reply, { kind: "http" }> | null, size: number) =>
  fmt
    .replace(/%\{http_code\}/g, String(r?.status ?? 0).padStart(3, "0"))
    .replace(/%\{response_code\}/g, String(r?.status ?? 0))
    .replace(/%\{size_download\}/g, String(size))
    .replace(/%\{time_total\}/g, "0.002000")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\r/g, "\r");

const curl: Command = {
  name: "curl",
  summary: "sends an HTTP request and prints the reply",
  spec: {
    flags: { i: "print the reply's status line and headers before the body", I: "send HEAD: the headers only", s: "silent: no progress meter or errors", S: "show errors even with -s", f: "fail on 4xx and 5xx replies: no body, exit 22", v: "show the request and reply as they go", L: "follow redirects", O: "save to a file named after the URL" },
    values: { o: "the file to save the body in", w: "what to print after the reply: %{http_code}", X: "the method to use", H: "a request header: 'Name: value'", d: "data to POST, as a form", J: "JSON to send: sets Content-Type and Accept" },
    repeat: ["H", "d", "J"],
    long: { include: "i", head: "I", silent: "s", "show-error": "S", fail: "f", verbose: "v", location: "L", "remote-name": "O", output: "o", "write-out": "w", request: "X", header: "H", data: "d", "data-raw": "d", json: "J" },
    longOnly: ["J"],
    operand: { label: "URL", note: (w) => `where the request goes: ${w}` },
  },
  optionError(message) {
    const bad = message.match(/'(-[^']*)'|-- '(.)'/);
    const word = bad?.[1] ?? (bad?.[2] ? `-${bad[2]}` : "");
    if (/requires/.test(message)) return { text: `curl: option ${word}: requires parameter\n${TRY}`, status: 2 };
    return { text: `curl: option ${word}: is unknown\n${TRY}`, status: 2 };
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const raw = operands[0];
    if (!raw) {
      ctx.err(TRY);
      return 2;
    }
    let url: URL;
    try {
      url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`);
    } catch {
      ctx.err(`curl: (3) URL rejected: Malformed input to a URL function\n`);
      return 3;
    }
    const silent = flags.has("s");
    const showErrors = !silent || flags.has("S");
    const data = values.get("d")?.split("\n").join("&");
    const json = values.get("J")?.split("\n").join("");
    const headers: [string, string][] = [["User-Agent", "curl/8.5.0"], ["Accept", json !== undefined ? "application/json" : "*/*"]];
    let body = "";
    if (json !== undefined) {
      body = json;
      headers.push(["Content-Type", "application/json"]);
    } else if (data !== undefined) {
      body = data;
      headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
    }
    for (const h of values.get("H")?.split("\n") ?? []) {
      const at = h.indexOf(":");
      if (at < 0) continue;
      const name = h.slice(0, at).trim();
      const value = h.slice(at + 1).trim();
      const i = headers.findIndex(([k]) => k.toLowerCase() === name.toLowerCase());
      if (i >= 0) headers.splice(i, 1);
      if (value) headers.push([name, value]);
    }
    const method = values.get("X") ?? (flags.has("I") ? "HEAD" : body ? "POST" : "GET");
    let reply = send(sh, url, method, headers, body);
    for (let hops = 0; flags.has("L") && reply.kind === "http" && reply.status >= 300 && reply.status < 400 && hops < 50; hops++) {
      const to = reply.headers.find(([k]) => k.toLowerCase() === "location")?.[1];
      if (!to) break;
      url = new URL(to, url);
      reply = send(sh, url, method === "POST" ? "GET" : method, headers, "");
    }
    const verbose = flags.has("v");
    const hostPort = url.port ? `${url.hostname}:${url.port}` : url.hostname;
    if (verbose) {
      const address = sh.resolveHost(url.hostname);
      if (address) {
        const port = url.port || (url.protocol === "https:" ? "443" : "80");
        ctx.err(`* Host ${url.hostname}:${port} was resolved.\n* IPv6: (none)\n* IPv4: ${address}\n*   Trying ${address}:${port}...\n`);
        if (reply.kind === "http") {
          ctx.err(`* Connected to ${url.hostname} (${address}) port ${port}\n`);
          const sent = [`${method} ${url.pathname}${url.search} HTTP/${reply.version === "2" ? "2" : "1.1"}`, `Host: ${hostPort}`, ...headers.map(([k, v]) => `${k}: ${v}`), ...(body ? [`Content-Length: ${body.length}`] : [])];
          ctx.err(`${sent.map((l) => `> ${l}\n`).join("")}> \n`);
        }
      }
    }
    // -w is written whatever happened: %{http_code} is 000 when nothing answered.
    const writeOutAfter = (r: Extract<Reply, { kind: "http" }> | null, size: number) => {
      if (values.has("w")) ctx.out(writeOut(values.get("w")!, r, size));
    };
    if (reply.kind === "error") {
      if (showErrors) ctx.err(`curl: (${reply.code}) ${reply.message}\n`);
      writeOutAfter(null, 0);
      return reply.code;
    }
    const statusLine = reply.version === "2" ? `HTTP/2 ${reply.status} ` : `HTTP/1.1 ${reply.status} ${STATUS_TEXT[reply.status] ?? ""}`;
    const head = `${statusLine}\n${reply.headers.map(([k, v]) => `${k}: ${v}\n`).join("")}\n`;
    if (verbose) ctx.err(`${head.split("\n").slice(0, -1).map((l) => `< ${l}\n`).join("")}`);
    if (flags.has("f") && reply.status >= 400) {
      if (showErrors) ctx.err(`curl: (22) The requested URL returned error: ${reply.status}\n`);
      writeOutAfter(reply, 0);
      return 22;
    }
    const shown = (flags.has("i") || flags.has("I") ? head : "") + (flags.has("I") ? "" : reply.body);
    const size = new TextEncoder().encode(reply.body).length;
    let file = values.get("o");
    if (flags.has("O")) {
      file = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
      if (!file) {
        if (showErrors) ctx.err("curl: Remote file name has no length!\n");
        return 23;
      }
    }
    // The meter goes to the terminal's error stream when the body doesn't go to the terminal.
    if (!silent && (file !== undefined || !ctx.tty)) ctx.err(meter(size, new TextEncoder().encode(body).length));
    if (file !== undefined) {
      const wrote = sh.fs.write(sh.resolve(file), shown, sh.who(), sh.now, { umask: sh.umask() });
      if (!wrote.ok) {
        if (showErrors) ctx.err(`curl: (23) Failure writing output to destination, passed ${size} returned 0\n`);
        return 23;
      }
    } else ctx.out(shown);
    writeOutAfter(reply, size);
    if (verbose) ctx.err(`* Connection #0 to host ${url.hostname} left intact\n`);
    return 0;
  },
};

export const CURL: Command[] = [curl];
