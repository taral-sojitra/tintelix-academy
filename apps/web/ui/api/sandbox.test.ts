import { createShop, parseRequests, type HttpRequest, type HttpResponse, type Shop } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { fetchInit, openSandbox, requestFromMessage, type SandboxMessage } from "./sandbox";

const req = (text: string): HttpRequest => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return p.requests[0]!;
};

type Listener = (e: { data?: unknown; ports?: { postMessage(v: unknown): void }[] }) => void;

/** A stand-in for navigator.serviceWorker: `controls` decides whether a worker takes over after register. */
function fakeContainer(controls: boolean) {
  const listeners: Record<string, Listener[]> = {};
  const c = {
    controller: null as object | null,
    registered: [] as [string, RegistrationOptions | undefined][],
    addEventListener: (t: string, fn: Listener) => (listeners[t] ??= []).push(fn),
    removeEventListener: (t: string, fn: Listener) => (listeners[t] = (listeners[t] ?? []).filter((f) => f !== fn)),
    startMessages: () => undefined,
    register: async (url: string, opts?: RegistrationOptions) => {
      c.registered.push([url, opts]);
      if (controls)
        setTimeout(() => {
          c.controller = {};
          for (const fn of listeners.controllerchange ?? []) fn({});
        }, 5);
      return {};
    },
    /** What the worker does with a sandbox fetch: posts it to the page and waits for the page's reply. */
    deliver: async (message: SandboxMessage): Promise<HttpResponse> => {
      let answer: HttpResponse | undefined;
      for (const fn of listeners.message ?? []) fn({ data: message, ports: [{ postMessage: (v) => (answer = v as HttpResponse) }] });
      return answer!;
    },
    listeners,
  };
  return c;
}

/** A fetch that plays the worker: hands the request to the page's listener, then returns the reply as a Response. */
const fetchVia = (c: ReturnType<typeof fakeContainer>, delay = 0) =>
  (async (url: string, init: RequestInit) => {
    await new Promise((r) => setTimeout(r, delay));
    const body = init.body ? new TextDecoder().decode(init.body as Uint8Array) : "";
    const res = await c.deliver({ type: "tintelix-api", method: String(init.method), url: `http://localhost${url}`, headers: (init.headers ?? []) as [string, string][], body });
    return new Response(res.body || null, { status: res.status, statusText: res.statusText, headers: res.headers.map(([k, v]): [string, string] => [k.toLowerCase(), v]) });
  }) as unknown as typeof fetch;

describe("fetchInit", () => {
  it("sends a GET with no body to the sandbox path", () => {
    expect(fetchInit(req("GET /v1/products?category=Books\nAccept: application/json"))).toEqual({
      url: "/sandbox/api/v1/products?category=Books",
      init: { method: "GET", headers: [["Accept", "application/json"]], credentials: "omit", cache: "no-store" },
    });
  });

  it("sends a body as bytes, so the browser adds no Content-Type of its own", () => {
    const { init } = fetchInit(req('POST /v1/customers\nContent-Type: application/json\n\n{"a":1}'));
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(init.body as Uint8Array)).toBe('{"a":1}');
  });
});

describe("requestFromMessage", () => {
  it("turns what the worker forwards back into the shop's request", () => {
    expect(requestFromMessage({ type: "tintelix-api", method: "GET", url: "http://localhost:3000/sandbox/api/v1/products/?category=%42ooks", headers: [["accept", "*/*"]], body: "" })).toEqual({
      method: "GET",
      target: "/v1/products/?category=%42ooks",
      path: "/v1/products",
      query: [["category", "Books"]],
      headers: [["accept", "*/*"]],
      body: "",
      line: 1,
    });
  });
});

describe("openSandbox", () => {
  it("answers in the page when there's no service worker", async () => {
    const s = await openSandbox({ container: undefined });
    expect(s.live).toBe(false);
    expect((await s.send(createShop(), req("GET /v1/products/3"))).status).toBe(200);
  });

  it("sends real fetch calls once the worker takes over, keeping the shop's own reply", async () => {
    const c = fakeContainer(true);
    const s = await openSandbox({ container: c as unknown as ServiceWorkerContainer, fetchFn: fetchVia(c), timeoutMs: 1000 });
    expect(c.registered).toEqual([["/sandbox-sw.js", { scope: "/" }]]);
    expect(s.live).toBe(true);
    const res = await s.send(createShop(), req("GET /v1/products/99"));
    expect(res).toMatchObject({ status: 404, statusText: "Not Found", headers: [["Content-Type", "application/problem+json"]] });
    s.dispose();
    expect(c.listeners.message).toEqual([]);
  });

  it("answers in the page when the worker never takes over", async () => {
    const c = fakeContainer(false);
    const s = await openSandbox({ container: c as unknown as ServiceWorkerContainer, fetchFn: fetchVia(c), timeoutMs: 20 });
    expect(s.live).toBe(false);
    expect((await s.send(createShop(), req("GET /v1/products/3"))).status).toBe(200);
  });

  it("sends one request at a time, so each reply comes from its own shop", async () => {
    const c = fakeContainer(true);
    const s = await openSandbox({ container: c as unknown as ServiceWorkerContainer, fetchFn: fetchVia(c, 10), timeoutMs: 1000 });
    const named = (name: string): Shop => ({ handle: () => ({ status: 200, statusText: "OK", headers: [["Content-Type", "text/plain"]], body: name }) });
    const [a, b] = await Promise.all([s.send(named("A"), req("GET /v1/products")), s.send(named("B"), req("GET /v1/products"))]);
    expect([a.body, b.body]).toEqual(["A", "B"]);
  });

  it("answers requests only a browser writes in the page, in their turn", async () => {
    const c = fakeContainer(true);
    const fetched: string[] = [];
    const via = fetchVia(c, 10);
    const s = await openSandbox({
      container: c as unknown as ServiceWorkerContainer,
      fetchFn: (url, init) => {
        fetched.push(String(url));
        return via(url, init);
      },
      timeoutMs: 1000,
    });
    const order: string[] = [];
    const named = (name: string): Shop => ({
      handle: () => {
        order.push(name);
        return { status: 200, statusText: "OK", headers: [["Content-Type", "text/plain"]], body: name };
      },
    });
    const replies = await Promise.all([
      s.send(named("A"), req("GET /v1/products/1")),
      s.send(named("B"), req("GET /v1/products/2\nOrigin: https://quiz.example")),
      s.send(named("C"), req("GET /v1/products/3")),
    ]);
    expect(replies.map((r) => r.body)).toEqual(["A", "B", "C"]);
    expect(order).toEqual(["A", "B", "C"]);
    expect(fetched.map((u) => u.replace(/^.*\/sandbox\/api/, ""))).toEqual(["/v1/products/1", "/v1/products/3"]);
  });
});
