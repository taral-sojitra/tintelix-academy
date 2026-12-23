import { checkApiTask } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { rateLimitingLesson } from "./lesson";

const KEY = "tx_live_9f2c4e7a1b";
const get = (path: string, key = KEY) => `GET ${path}\nX-API-Key: ${key}`;
const join = (...parts: string[]) => parts.join("\n\n###\n");
const five = (path: string) => join(...Array.from({ length: 5 }, () => get(path)));
const ok = async (id: string, input: string) => (await checkApiTask(rateLimitingLesson.tasks.find((t) => t.id === id)!, input, undefined, rateLimitingLesson.shop)).feedback.ok;

describe("lesson 16's tasks need what they ask for", () => {
  it("other-budget needs the test script's key on the sixth request", async () => {
    expect(await ok("other-budget", five("/v1/products/12"))).toBe(false);
    expect(await ok("other-budget", get("/v1/products/12"))).toBe(false);
    expect(await ok("other-budget", `${five("/v1/products/12")}\n\n### wait 10s\n${get("/v1/products/12")}`)).toBe(false);
  });

  it("wait-long-enough needs the six requests and the wait", async () => {
    expect(await ok("wait-long-enough", get("/v1/products/7"))).toBe(false);
    expect(await ok("wait-long-enough", join(five("/v1/products/7"), get("/v1/products/7", "tx_test_5d81c3")))).toBe(false);
    expect(await ok("wait-long-enough", `${join(...Array.from({ length: 4 }, () => get("/v1/products/7")))}\n\n### wait 5s\n${get("/v1/products/7")}`)).toBe(false);
    expect(await ok("wait-long-enough", `${five("/v1/products/7")}\n\n### wait 30s\n${get("/v1/products/7")}`)).toBe(true);
  });
});
