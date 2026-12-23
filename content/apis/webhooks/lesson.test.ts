import { checkApiTask } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { webhooksLesson } from "./lesson";

const check = async (id: string, input: string) => (await checkApiTask(webhooksLesson.tasks.find((t) => t.id === id)!, input, undefined, webhooksLesson.shop)).feedback;
const task = (id: string) => webhooksLesson.tasks.find((t) => t.id === id)!;
const withWait = (wait: string) => task("wait-for-retry").solution.replace("### wait 6m", `### wait ${wait}`);

describe("lesson 20's retry task", () => {
  it("passes any wait long enough for the third try", async () => {
    expect(await check("wait-for-retry", withWait("305s"))).toEqual({ ok: true });
    expect(await check("wait-for-retry", withWait("1h"))).toEqual({ ok: true });
  });

  it("fails a wait that ends before it", async () => {
    expect((await check("wait-for-retry", withWait("304s"))).ok).toBe(false);
    expect((await check("wait-for-retry", withWait("10s"))).ok).toBe(false);
  });
});

describe("lesson 20's delivery task", () => {
  it("needs the payment: deliveries of an endpoint that got nothing don't pass", async () => {
    const solution = task("see-the-delivery").solution;
    const unpaid = solution.replace(/POST \/v1\/payments[\s\S]*?\}\n\n###\n/, "");
    expect(unpaid).not.toContain("/v1/payments");
    expect((await check("see-the-delivery", unpaid)).ok).toBe(false);
  });
});
