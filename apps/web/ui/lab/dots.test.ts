import { apiFlood, evaluate, orderEmails, partnerBreaker, recipeRush } from "@tintelix/content/lab";
import { dotRoutes } from "./dots";

describe("Design Lab dots", () => {
  it("routes reads through the cache and writes to the database, weighted by the model's shares", () => {
    const r = evaluate(recipeRush.reference, recipeRush.traffic);
    const routes = dotRoutes(r);
    expect(routes.map((x) => [x.kind, x.links, x.stopAt])).toEqual([
      ["hit", ["users>lb", "lb>app", "app>cache"], null],
      ["miss", ["users>lb", "lb>app", "app>cache", "app>db"], null],
      ["write", ["users>lb", "lb>app", "app>db"], null],
    ]);
    [5400 / 6300, 600 / 6300, 300 / 6300].forEach((w, i) => expect(routes[i]!.weight).toBeCloseTo(w, 12));
    expect(dotRoutes({ ok: false, problem: "x" })).toEqual([]);
  });

  it("stops a class at the overloaded part and marks it as failing", () => {
    const r = evaluate(recipeRush.start, recipeRush.traffic);
    const routes = dotRoutes(r);
    const fail = routes.filter((x) => x.kind === "fail");
    expect(fail.map((x) => [x.links, x.stopAt])).toEqual([
      [["users>app"], "app"],
      [["users>app"], "app"],
    ]);
    const total = routes.reduce((s, x) => s + x.weight, 0);
    expect(total).toBeCloseTo(1, 9);
    expect(fail.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1 - 1600 / 6300, 9);
    expect(routes.filter((x) => x.kind === "read")[0]!.links).toEqual(["users>app", "app>db"]);
  });

  it("sends jobs from the app servers through the queue to the workers, and stops the refused flood at the gateway", () => {
    const jobs = dotRoutes(evaluate(orderEmails.reference, orderEmails.traffic));
    expect(jobs.find((x) => x.kind === "job")).toMatchObject({ links: ["app>queue", "queue>workers"], stopAt: null });
    expect(jobs.find((x) => x.kind === "write")!.links).toEqual(["users>lb", "lb>app", "app>db"]);
    expect(jobs.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1, 9);
    expect(jobs.find((x) => x.kind === "job")!.weight).toBeCloseTo(500 / 3500, 9);
    const flood = dotRoutes(evaluate(apiFlood.reference, apiFlood.traffic));
    const refused = flood.find((x) => x.kind === "fail")!;
    expect(refused).toMatchObject({ links: ["users>gateway"], stopAt: "gateway" });
    expect(refused.weight).toBeCloseTo(19900 / 22400, 9);
    expect(flood.find((x) => x.kind === "flood")!.links).toEqual(["users>gateway", "gateway>app", "app>db"]);
    expect(flood.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1, 9);
  });

  it("stops a failing dot at the end of its wires when the part that failed isn't on them", () => {
    const r = evaluate(orderEmails.reference, orderEmails.traffic);
    if (!r.ok) throw new Error(r.problem);
    const write = r.classes.find((c) => c.kind === "write")!;
    const broken = { ...r, classes: [{ ...write, servedPerSec: write.perSec / 2, failedAt: "queue" }] };
    const fail = dotRoutes(broken).find((x) => x.kind === "fail")!;
    expect(fail.links).toEqual(write.links);
    expect(fail.stopAt).toBe("db");
  });

  it("draws emails the workers can't keep up with as a backlog at the queue", () => {
    const two = { ...orderEmails.reference, parts: orderEmails.reference.parts.map((p) => (p.kind === "workers" ? { ...p, machines: 2 } : p)) };
    const routes = dotRoutes(evaluate(two, orderEmails.traffic));
    expect(routes.some((r) => r.kind === "fail")).toBe(false);
    const backlog = routes.find((r) => r.kind === "backlog")!;
    expect(backlog).toMatchObject({ links: ["app>queue"], stopAt: "queue" });
    expect(backlog.weight).toBeCloseTo((500 - 500 / 1.25) / 3500, 9);
  });

  it("draws the partner calls from the app servers to the partner", () => {
    const off = { ...partnerBreaker.reference, parts: partnerBreaker.reference.parts.map((p) => (p.kind === "app" ? { ...p, breaker: false } : p)) };
    const routes = dotRoutes(evaluate(off, partnerBreaker.traffic));
    expect(routes.find((r) => r.kind === "call")).toMatchObject({ links: ["app>partner"], stopAt: null });
  });
});

