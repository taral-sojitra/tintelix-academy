import { builtByBrowser, problem, requestFromParts, SANDBOX_BASE, type HttpRequest, type HttpResponse, type Send, type Shop } from "@tintelix/api";

/** What the worker posts to the page for each sandbox request, with a port for the reply. */
export interface SandboxMessage {
  type: "tintelix-api";
  method: string;
  url: string;
  headers: [string, string][];
  body: string;
}

export interface Sandbox {
  send: Send;
  /** True when requests go through the browser's fetch (and show in the Network tab); false when the page answers them itself. */
  live: boolean;
  dispose(): void;
}

/**
 * A request as fetch sends it: to the sandbox path, the body as bytes so the browser adds no Content-Type of its own,
 * no cookies and no HTTP cache, so every send reaches the shop as written.
 */
export function fetchInit(req: HttpRequest): { url: string; init: RequestInit } {
  return {
    url: SANDBOX_BASE + req.target,
    init: { method: req.method, headers: req.headers, credentials: "omit", cache: "no-store", ...(req.body ? { body: new TextEncoder().encode(req.body) } : {}) },
  };
}

export const requestFromMessage = (m: SandboxMessage): HttpRequest => requestFromParts(m.method, m.url, m.headers, m.body);

/** Waits up to timeoutMs for a service worker to control the page. */
function controlled(c: ServiceWorkerContainer, timeoutMs: number): Promise<boolean> {
  if (c.controller) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      clearTimeout(timer);
      c.removeEventListener("controllerchange", onChange);
      resolve(v);
    };
    const onChange = () => {
      if (c.controller) done(true);
    };
    const timer = setTimeout(() => done(!!c.controller), timeoutMs);
    c.addEventListener("controllerchange", onChange);
  });
}

const local: Send = async (shop, req) => shop.handle(req);

/**
 * The page's end of the practice API (the APIs design, "Transport"). Registers the worker for the whole site, since a
 * page reached by client-side navigation keeps the scope it was first loaded at, and answers what it forwards from the
 * shop the current send names. Sends run one at a time. Without a worker in control, the page answers in-page.
 */
export async function openSandbox({
  container = typeof navigator === "undefined" ? undefined : navigator.serviceWorker,
  fetchFn = (url: RequestInfo | URL, init?: RequestInit) => fetch(url, init),
  timeoutMs = 3000,
}: { container?: ServiceWorkerContainer; fetchFn?: typeof fetch; timeoutMs?: number } = {}): Promise<Sandbox> {
  if (!container) return { send: local, live: false, dispose: () => undefined };
  let target: Shop | null = null;
  let last: HttpResponse | null = null;
  const onMessage = (e: MessageEvent) => {
    const m = e.data as SandboxMessage | undefined;
    const port = e.ports?.[0];
    if (m?.type !== "tintelix-api" || !port) return;
    if (!target) return port.postMessage(problem(503, "This page isn't sending a request right now."));
    last = target.handle(requestFromMessage(m));
    port.postMessage(last);
  };
  container.addEventListener("message", onMessage);
  container.startMessages?.();
  const dispose = () => container.removeEventListener("message", onMessage);

  let live = false;
  try {
    await container.register("/sandbox-sw.js", { scope: "/" });
    live = await controlled(container, timeoutMs);
  } catch {
    live = false;
  }
  if (!live) return { send: local, live, dispose };

  let queue: Promise<unknown> = Promise.resolve();
  const send: Send = (shop, req) => {
    const run = queue.then(async (): Promise<HttpResponse> => {
      // fetch can't send Origin or the Access-Control-Request headers, so the shop answers those here, in turn.
      if (builtByBrowser(req)) return shop.handle(req);
      target = shop;
      last = null;
      try {
        const { url, init } = fetchInit(req);
        const res = await fetchFn(url, init);
        const body = await res.text();
        // The shop's own reply keeps its headers' case; the Response is the fallback if it somehow didn't come through.
        return last ?? { status: res.status, statusText: res.statusText, headers: [...res.headers.entries()], body };
      } catch {
        return last ?? shop.handle(req);
      } finally {
        target = null;
        last = null;
      }
    });
    queue = run.catch(() => undefined);
    return run;
  };
  return { send, live, dispose };
}
