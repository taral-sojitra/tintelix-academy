import { describe, expect, it } from "vitest";
import { sendAll } from "./check";
import { header, type HttpResponse } from "./http";
import { parseRequests } from "./parse";
import { createShop, type ShopOptions } from "./shop";

const R: ShopOptions = { apiKeys: true, rateLimit: true };
const KEY = "tx_live_9f2c4e7a1b";
const run = async (parts: string[], options: ShopOptions = R): Promise<HttpResponse[]> => {
  const p = parseRequests(parts.join("\n\n###"));
  if (!p.ok) throw new Error(p.message);
  return (await sendAll(createShop(options), p.requests)).map((x) => x.response);
};
const get = (path = "/v1/products/3", key = KEY) => `\nGET ${path}\nX-API-Key: ${key}`;
const times = (n: number, part = get()) => Array.from({ length: n }, () => part);
const limit = (r: HttpResponse) => [r.status, header(r.headers, "RateLimit"), header(r.headers, "Retry-After") ?? null];

describe("a shop with rate limits", () => {
  it("says the policy and what's left on every counted reply", async () => {
    const [r] = await run([get()]);
    expect(header(r!.headers, "RateLimit-Policy")).toBe('"burst";q=5;w=10');
    expect(limit(r!)).toEqual([200, '"burst";a=4;w=10', null]);
  });

  it("refuses the sixth request in ten seconds, saying when to come back", async () => {
    const replies = await run(times(7));
    expect(replies.slice(0, 5).map((r) => header(r.headers, "RateLimit"))).toEqual(['"burst";a=4;w=10', '"burst";a=3;w=10', '"burst";a=2;w=10', '"burst";a=1;w=10', '"burst";a=0;w=10']);
    expect(limit(replies[5]!)).toEqual([429, '"burst";a=0;w=10', "10"]);
    expect(JSON.parse(replies[5]!.body).detail).toBe("Slow down: this key may make 5 requests every 10 seconds. Try again in 10 seconds.");
    expect(replies[6]!.status).toBe(429);
  });

  it("starts a new window exactly when the old one ends", async () => {
    expect(limit((await run([...times(5), " wait 10s" + get()])).at(-1)!)).toEqual([200, '"burst";a=4;w=10', null]);
    const early = (await run([...times(5), " wait 9s" + get()])).at(-1)!;
    expect(limit(early)).toEqual([429, '"burst";a=0;w=1', "1"]);
    expect(JSON.parse(early.body).detail).toBe("Slow down: this key may make 5 requests every 10 seconds. Try again in 1 second.");
    expect(header((await run([get(), " wait 4s" + get()])).at(-1)!.headers, "RateLimit")).toBe('"burst";a=3;w=6');
  });

  it("doesn't spend the quota or the limit on refused requests", async () => {
    const replies = await run([...times(7), " wait 10s" + get("/v1/keys/current")]);
    expect(JSON.parse(replies.at(-1)!.body).used).toBe(6);
    const after401 = await run([...times(6, "\nGET /v1/products/3"), ...times(5)]);
    expect(after401.slice(6).map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
  });

  it("gives each key its own budget", async () => {
    expect(limit((await run([...times(5), get("/v1/products/3", "tx_test_5d81c3")])).at(-1)!)).toEqual([200, '"burst";a=4;w=10', null]);
  });

  it("limits a shop without keys as one client", async () => {
    const replies = await run(times(6, "\nGET /v1/products/3"), { rateLimit: true });
    expect(replies[4]!.status).toBe(200);
    expect(JSON.parse(replies[5]!.body).detail).toBe("Slow down: this client may make 5 requests every 10 seconds. Try again in 10 seconds.");
  });

  it("leaves other shops without limits", async () => {
    const replies = await run(times(6, "\nGET /v1/products/3"), {});
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(header(replies[0]!.headers, "RateLimit")).toBeUndefined();
  });
});
