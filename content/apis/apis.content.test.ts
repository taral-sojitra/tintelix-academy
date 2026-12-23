import { appRows, checkApiTask, headerClaims, itemCount, jsonAt, parseRequests, runApiStep, sameJson } from "@tintelix/api";
import { ApiLesson } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { apiLessons, getApiLesson, getSubject, lessonFacts, lessonSummaries } from "../index";

/** The HLD's APIs plan: 20 lessons in 5 modules, in teaching order. */
const HLD_MODULES: [string, string[]][] = [
  ["HTTP basics", ["what-is-an-api", "request-and-response", "http-methods", "status-codes", "headers", "json"]],
  ["Designing REST APIs", ["rest", "endpoints", "parameters", "pagination", "versioning", "openapi"]],
  ["Security", ["api-keys", "oauth-jwt", "cors"]],
  ["Reliability", ["rate-limiting", "idempotency"]],
  ["Beyond REST", ["graphql", "grpc", "webhooks"]],
];

describe("the APIs subject", () => {
  it("lists 20 lessons in five modules, in the HLD's order", () => {
    const apis = getSubject("apis")!;
    expect(apis.modules.map((m) => m.title)).toEqual(HLD_MODULES.map(([t]) => t));
    expect(lessonSummaries("apis").map((l) => l.slug)).toEqual(HLD_MODULES.flatMap(([, slugs]) => slugs));
  });

  it("gives every lesson a hook title of 40 characters or fewer", () => {
    for (const l of lessonSummaries("apis")) {
      expect(l.title?.length ?? 0, l.slug).toBeGreaterThan(0);
      expect(l.title!.length, l.slug).toBeLessThanOrEqual(40);
    }
  });

  it("opens the written lessons, lesson 1 first", () => {
    const all = lessonSummaries("apis");
    expect(all[0]).toMatchObject({ id: "api-what-is-an-api", order: 1, available: true, title: "Ask the shop, not its database", href: "/apis/what-is-an-api" });
    expect(all.filter((l) => l.available).map((l) => l.id)).toEqual(apiLessons.map((l) => l.id));
  });

  it("builds on earlier API lessons, or on System Design lessons that exist", () => {
    const order = lessonSummaries("apis").map((l) => l.id);
    const sd = new Set(lessonSummaries("system-design").map((l) => l.id));
    for (const stub of getSubject("apis")!.modules.flatMap((m) => m.lessons)) {
      for (const b of stub.buildsOn) {
        if (b.startsWith("api-")) expect(order.indexOf(b), `${stub.id} builds on ${b}`).toBeLessThan(order.indexOf(stub.id));
        else expect(sd.has(b), `${stub.id} builds on System Design's ${b}`).toBe(true);
      }
    }
    expect(getSubject("apis")!.modules[3]!.lessons.map((l) => l.buildsOn)).toEqual([["api-status-codes", "api-api-keys", "rate-limiting"], ["api-http-methods", "idempotency"]]);
  });

  it("finds a lesson by slug and counts its tasks", () => {
    expect(getApiLesson("what-is-an-api")?.id).toBe("api-what-is-an-api");
    expect(getApiLesson("nope")).toBeUndefined();
    expect(lessonFacts("apis", "what-is-an-api")).toMatchObject({ title: "Ask the shop, not its database", unit: "task", steps: 4 });
  });
});

describe("lesson 1's Home task", () => {
  it("needs the filter: a cursor page of the end of the list doesn't pass", async () => {
    const task = getApiLesson("what-is-an-api")!.tasks.find((t) => t.id === "home")!;
    expect(task.solution).toBe("GET /v1/products?category=Home");
    expect((await checkApiTask(task, "GET /v1/products?cursor=MTI")).feedback.ok).toBe(false);
    expect((await checkApiTask(task, "GET /v1/products?limit=4&cursor=NQ")).feedback.ok).toBe(false);
  });
});

/** Work in this process's CPU time, in ms (see the SQL content test). */
async function cpuTime<T>(work: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = process.cpuUsage();
  const value = await work();
  const used = process.cpuUsage(start);
  return { value, ms: (used.user + used.system) / 1000 };
}

describe.each(apiLessons.map((l) => [l.slug, l] as const))("API lesson %s", (_, lesson) => {
  const stub = getSubject("apis")!.modules.flatMap((m) => m.lessons).find((s) => s.id === lesson.id);

  it("matches the schema and its listing", () => {
    expect(ApiLesson.safeParse(lesson).error?.issues ?? []).toEqual([]);
    expect(stub, "listed in the APIs subject").toBeDefined();
    expect({ slug: lesson.slug, topic: lesson.topic, title: lesson.title, buildsOn: lesson.buildsOn }).toEqual({ slug: stub!.slug, topic: stub!.topic, title: stub!.title, buildsOn: stub!.buildsOn });
  });

  it.each(lesson.walk.map((st, i) => [st.id, i] as const))("walk step %s sends and shows what it says", async (_, i) => {
    const step = lesson.walk[i]!;
    const { value: run, ms } = await cpuTime(() => runApiStep(step, undefined, lesson.shop));
    expect(ms, "runs within 500 ms of work").toBeLessThan(500);
    if (step.recorded) {
      expect(run.kind === "parse" ? run.message : run.kind, "the recorded reply reads as HTTP").toBe("recorded");
      expect(step.recorded.request, "the recorded request starts METHOD URL").toMatch(/^[A-Z]+ \S+( HTTP\/\S+)?(\n|$)/);
      return;
    }
    if (!step.request) return expect(run.kind).toBe("none");
    if (step.expect?.error !== undefined) {
      expect(run.kind, "fails to parse on purpose").toBe("parse");
      if (run.kind === "parse") expect(run.message).toContain(step.expect.error);
      return;
    }
    expect(run.kind === "parse" ? run.message : run.kind, "sends").toBe("sent");
    if (run.kind !== "sent") return;
    const reply = run.exchanges.at(-1)!.response;
    expect(reply.status, "expect.status").toBe(step.expect!.status);
    if (step.expect?.items !== undefined) expect(itemCount(reply.body), "expect.items").toBe(step.expect.items);
    expect(headerClaims(reply, step.expect?.headers ?? {}), "expect.headers").toEqual([]);
    for (const c of step.expect?.json ?? []) {
      const at = jsonAt(reply.body, c.pointer);
      if (c.exists !== undefined) expect(at.found, `${c.pointer} exists`).toBe(c.exists);
      if ("equals" in c) expect(at.found && sameJson(at.value, c.equals), `${c.pointer} equals ${JSON.stringify(c.equals)} (it's ${JSON.stringify(at.value)})`).toBe(true);
    }
    if (step.predict?.of === "status") expect(step.predict.options[step.predict.answer], "the right option is the status").toBe(String(reply.status));
    if (step.predict?.of === "items") expect(step.predict.options[step.predict.answer], "the right option is the item count").toBe(String(itemCount(reply.body)));
    const view = step.app === null ? null : (step.app ?? lesson.app);
    if (view && reply.status < 300) {
      const rows = appRows(reply.body);
      for (const f of Object.values(view.fields)) if (f) expect(rows?.columns, `app field ${f}`).toContain(f);
    }
  });

  it.each(lesson.tasks.map((t) => [t.id, t] as const))("task %s: starter parses, solution passes, the walk gives nothing away", async (_, task) => {
    expect(parseRequests(task.starter).ok, "the starter parses").toBe(true);
    expect((await checkApiTask(task, task.starter, undefined, lesson.shop)).feedback.ok, "the starter doesn't already pass").toBe(false);
    expect((await checkApiTask(task, task.solution, undefined, lesson.shop)).feedback, "the solution passes its own check").toEqual({ ok: true });
    for (const step of lesson.walk.filter((s) => s.request)) expect((await checkApiTask(task, step.request!, undefined, lesson.shop)).feedback.ok, `walk step ${step.id} passes ${task.id}`).toBe(false);
  });

  it.each(lesson.tasks.filter((t) => /\?[^\s]*&/.test(t.solution)).map((t) => [t.id, t] as const))("task %s: the solution passes with its query in another order", async (_, task) => {
    const flipped = task.solution.replace(/^(\S+ [^?\s]+\?)(\S+)$/gm, (_, head: string, query: string) => head + query.split("&").reverse().join("&"));
    expect(flipped).not.toBe(task.solution);
    expect((await checkApiTask(task, flipped, undefined, lesson.shop)).feedback).toEqual({ ok: true });
  });
});
