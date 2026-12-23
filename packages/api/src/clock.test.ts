import { describe, expect, it } from "vitest";
import { sendAll } from "./check";
import { header } from "./http";
import { parseRequests } from "./parse";
import { createShop } from "./shop";

const parsed = (text: string) => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  return p.requests;
};

describe("waits", () => {
  it("reads a wait from the separator line", () => {
    const r = parsed("GET /v1/products/3\n\n### wait 10s\nGET /v1/products/5\n\n### WAIT 2m\nGET /v1/products/6\n\n### wait 25h\nGET /v1/products/7\n\n### next one\nGET /v1/products/8");
    expect(r.map((x) => x.wait)).toEqual([undefined, 10, 120, 90000, undefined]);
    expect(parsed("GET /v1/products/3\n\n### wait10s\nGET /v1/products/5\n\n###wait 2m\nGET /v1/products/6\n\n### waiting room\nGET /v1/products/7").map((x) => x.wait)).toEqual([undefined, 10, 120, undefined]);
  });

  it("says how to write a wait it can't read", () => {
    for (const bad of ["### wait", "### wait ten", "### wait 8d", "### wait 0s", "### wait 169h", "### wait 10 seconds", "### wait10"]) {
      const p = parseRequests(`GET /v1/products/3\n\n${bad}\nGET /v1/products/5`);
      expect(p.ok ? "parsed" : p.message, bad).toBe("Write a wait as ### wait 10s, with s, m or h, up to 7 days.");
      expect(p.ok ? 0 : p.line, bad).toBe(3);
    }
    expect(parseRequests("GET /v1/products/3\n\n### wait 168h\nGET /v1/products/5").ok).toBe(true);
  });

  it("moves the shop's clock before the request that follows it", async () => {
    const shop = createShop({ apiKeys: true });
    const key = (line: string) => `${line}\nX-API-Key: tx_test_5d81c3`;
    const run = await sendAll(shop, parsed([1, 2, 3, 4, 5, 6].map(() => key("GET /v1/products/3")).join("\n\n###\n")));
    expect(header(run.at(-1)!.response.headers, "Retry-After")).toBe("50400");
    const later = await sendAll(createShop({ apiKeys: true }), parsed(`${[1, 2, 3, 4, 5].map(() => key("GET /v1/products/3")).join("\n\n###\n")}\n\n### wait 10s\n${key("GET /v1/products/3")}`));
    expect(header(later.at(-1)!.response.headers, "Retry-After")).toBe("50390");
  });
});
