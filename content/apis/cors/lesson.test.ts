import { checkApiTask } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { corsLesson } from "./lesson";

const task = (id: string) => corsLesson.tasks.find((t) => t.id === id)!;
const check = async (id: string, input: string) => (await checkApiTask(task(id), input, undefined, corsLesson.shop)).feedback;

describe("lesson 15's preflight tasks judge what the browser declares", () => {
  it("fails a preflight for the wrong method", async () => {
    const wrong = task("signup-preflight").solution.replace("Access-Control-Request-Method: POST", "Access-Control-Request-Method: GET");
    expect(await check("signup-preflight", wrong)).toMatchObject({ ok: false, kind: "header" });
    expect(await check("auth-preflight", task("auth-preflight").solution.replace("Method: GET", "Method: HEAD"))).toMatchObject({ ok: false, kind: "header" });
  });

  it("fails a preflight from the wrong site", async () => {
    expect(await check("auth-preflight", task("auth-preflight").solution.replace("https://admin.tintelix.app", "https://shop.tintelix.app"))).toMatchObject({ ok: false, kind: "header" });
  });

  it("passes the same preflight however its headers are written", async () => {
    const s = task("signup-preflight").solution;
    expect(await check("signup-preflight", s.replace("content-type", "Content-Type"))).toEqual({ ok: true });
    const [line, ...headers] = s.split("\n");
    expect(await check("signup-preflight", [line, ...headers.reverse()].join("\n"))).toEqual({ ok: true });
    expect(await check("signup-preflight", s.replace("Access-Control-Request-Method", "access-control-request-method"))).toEqual({ ok: true });
  });
});
