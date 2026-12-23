import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

/** The worker as the browser runs it: its source evaluated against a stand-in `self`. */
const SOURCE = readFileSync(fileURLToPath(new URL("../../public/sandbox-sw.js", import.meta.url)), "utf8");

type Listener = (event: unknown) => void;
interface Posted {
  message: { type: string; method: string; url: string; headers: [string, string][]; body: string };
  port: MessagePort;
}

/** URLPattern isn't in Node 22; the worker reads it from self, so a stand-in records what it was given. */
class FakePattern {
  constructor(public init: { pathname: string }) {}
}

function boot(answer?: (m: Posted["message"]) => unknown, withPattern = true) {
  const listeners: Record<string, Listener> = {};
  const posted: Posted[] = [];
  const client = {
    postMessage(message: Posted["message"], ports: MessagePort[]) {
      posted.push({ message, port: ports[0]! });
      const reply = answer?.(message);
      if (reply !== undefined) ports[0]!.postMessage(reply);
    },
  };
  const self = {
    location: { origin: "http://localhost" },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: vi.fn(),
    clients: { get: vi.fn(async (id: string) => (id === "c1" ? client : undefined)), claim: vi.fn(async () => undefined) },
    ...(withPattern ? { URLPattern: FakePattern } : {}),
  };
  new Function("self", SOURCE)(self);
  const fetchEvent = (url: string, init: RequestInit = {}, clientId = "c1") => {
    let responded: Promise<Response> | undefined;
    listeners.fetch!({ request: new Request(url, init), clientId, respondWith: (p: Promise<Response>) => (responded = p) });
    return responded;
  };
  return { listeners, self, posted, fetchEvent };
}

const reply = (status: number, body = "", headers: [string, string][] = [["Content-Type", "application/json"]]) => ({ status, statusText: status === 200 ? "OK" : "No Content", headers, body });

afterEach(() => {
  vi.useRealTimers();
});

describe("the sandbox worker", () => {
  it("forwards a sandbox request to the page that sent it and returns the page's reply", async () => {
    const w = boot(() => reply(200, '{"data":[]}', [["Content-Type", "application/json"], ["X-Shop", "tintelix"]]));
    const res = await w.fetchEvent("http://localhost/sandbox/api/v1/products?category=Books", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"a":1}' })!;
    expect(w.posted[0]!.message).toEqual({
      type: "tintelix-api",
      method: "POST",
      url: "http://localhost/sandbox/api/v1/products?category=Books",
      headers: [["content-type", "application/json"]],
      body: '{"a":1}',
    });
    expect([res.status, res.statusText, res.headers.get("x-shop"), await res.text()]).toEqual([200, "OK", "tintelix", '{"data":[]}']);
  });

  it("leaves every other request alone", () => {
    const w = boot();
    expect(w.fetchEvent("http://localhost/sql/select")).toBeUndefined();
    expect(w.fetchEvent("http://localhost/sandbox/apix")).toBeUndefined();
    expect(w.fetchEvent("https://other.example/sandbox/api/v1/products")).toBeUndefined();
  });

  it("sends no body with HEAD, 204 or 304", async () => {
    const head = boot(() => reply(200, "ignored"));
    expect(await (await head.fetchEvent("http://localhost/sandbox/api/v1/products", { method: "HEAD" })!).text()).toBe("");
    for (const status of [204, 304]) {
      const w = boot(() => reply(status, "ignored"));
      const res = await w.fetchEvent("http://localhost/sandbox/api/v1/products")!;
      expect([res.status, await res.text()]).toEqual([status, ""]);
    }
  });

  it("says to open a lesson when no page sent the request", async () => {
    const w = boot();
    const res = await w.fetchEvent("http://localhost/sandbox/api/v1/products", {}, "")!;
    expect([res.status, res.headers.get("content-type")]).toEqual([503, "application/problem+json"]);
    expect((await res.json()).detail).toMatch(/Open an API lesson/);
  });

  it("gives up after five seconds without an answer", async () => {
    vi.useFakeTimers();
    const w = boot();
    const pending = w.fetchEvent("http://localhost/sandbox/api/v1/products")!;
    await vi.advanceTimersByTimeAsync(5000);
    const res = await pending;
    expect(res.status).toBe(504);
    expect((await res.json()).detail).toMatch(/didn't answer in time/);
  });

  it("takes over at once and routes everything but the sandbox straight to the network", async () => {
    const w = boot();
    const addRoutes = vi.fn(async () => undefined);
    const waits: Promise<unknown>[] = [];
    w.listeners.install!({ addRoutes, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(w.self.skipWaiting).toHaveBeenCalled();
    const routes = (addRoutes.mock.calls[0] as unknown as [{ condition: { urlPattern: FakePattern }; source: string }[]])[0];
    expect(routes.map((r) => [r.condition.urlPattern.init, r.source])).toEqual([[{ pathname: "/sandbox/api/*" }, "fetch-event"], [{ pathname: "/*" }, "network"]]);
    // Browsers without static routes (no addRoutes, or no URLPattern) still install.
    w.listeners.install!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const bare = boot(undefined, false);
    const unused = vi.fn();
    bare.listeners.install!({ addRoutes: unused, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(unused).not.toHaveBeenCalled();
    const activated: Promise<unknown>[] = [];
    w.listeners.activate!({ waitUntil: (p: Promise<unknown>) => activated.push(p) });
    await Promise.all(activated);
    expect(w.self.clients.claim).toHaveBeenCalled();
  });
});
