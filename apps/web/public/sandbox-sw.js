/*
 * Tintelix practice API. API lessons send real fetch calls to /sandbox/api/…; this worker hands each one to the page
 * that sent it, whose mock Tintelix Shop answers, and returns that reply. Nothing leaves the browser, but every request
 * shows in the Network tab like any other. Every other request goes straight to the network.
 */
const BASE = "/sandbox/api/";
const WAIT_MS = 5000;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Static routes, where the browser has them: only sandbox requests wake this worker; the rest of the site skips it.
  if (typeof event.addRoutes === "function" && typeof self.URLPattern === "function") {
    try {
      event.waitUntil(
        Promise.resolve(
          event.addRoutes([
            { condition: { urlPattern: new self.URLPattern({ pathname: `${BASE}*` }) }, source: "fetch-event" },
            { condition: { urlPattern: new self.URLPattern({ pathname: "/*" }) }, source: "network" },
          ]),
        ).catch(() => undefined),
      );
    } catch {
      // A browser that can't take these routes sends every request through the fetch handler below, which is fine.
    }
  }
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  event.respondWith(answer(event));
});

function problem(status, title, detail) {
  return new Response(JSON.stringify({ type: "about:blank", title, status, detail }), { status, statusText: title, headers: { "Content-Type": "application/problem+json" } });
}

async function answer(event) {
  const client = event.clientId ? await self.clients.get(event.clientId) : undefined;
  if (!client) return problem(503, "Service Unavailable", "Open an API lesson to use the practice API: the lesson page answers its requests.");
  const req = event.request;
  const body = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
  const channel = new MessageChannel();
  const reply = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), WAIT_MS);
    channel.port1.onmessage = (m) => {
      clearTimeout(timer);
      resolve(m.data);
    };
  });
  client.postMessage({ type: "tintelix-api", method: req.method, url: req.url, headers: [...req.headers], body }, [channel.port2]);
  const data = await reply;
  channel.port1.close();
  if (!data) return problem(504, "Gateway Timeout", "The lesson page didn't answer in time. Reload it and try again.");
  const empty = req.method === "HEAD" || data.status === 204 || data.status === 304;
  return new Response(empty ? null : data.body, { status: data.status, statusText: data.statusText, headers: data.headers });
}
