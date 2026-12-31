import type { LabDesign, LabPartKind } from "@tintelix/schema";
import { checkGoals, freshReads, oneMachineDown } from "./goals";
import { evaluate, type LabResult } from "./model";
import { SLOTS } from "./parts";

/** A design from machine counts (0 leaves a kind out; `db: [shards, machines]` shards it) and links written "from>to". */
function d(machines: Partial<Record<Exclude<LabPartKind, "db">, number>> & { db?: number | [number, number] }, links: string[]): LabDesign {
  const parts: LabDesign["parts"] = [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [LabPartKind, number | [number, number]][]) {
    if (!n) continue;
    if (Array.isArray(n)) parts.push({ id: kind, kind, machines: n[1], shards: n[0], ...SLOTS[kind] });
    else parts.push({ id: kind, kind, machines: n, ...SLOTS[kind] });
  }
  return { parts, links: links.map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })) };
}
const LB = ["users>lb", "lb>app", "app>db"];
const payments = { reads: 3000, writes: 600, hitRate: 0 };
const recipe = { reads: 6000, writes: 300, hitRate: 0.9 };
const down = (x: LabDesign, t = payments, p99 = 35) => oneMachineDown(x, t, evaluate(x, t), p99);

describe("Design Lab goals", () => {
  it("marks served, p99 and machines as before", () => {
    const goals = { p99Ms: 50, machines: 8 };
    const ref = d({ lb: 1, app: 5, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]);
    const r = evaluate(ref, recipe);
    expect(checkGoals(ref, recipe, r, goals)).toEqual([
      { id: "served", met: true },
      { id: "p99", met: true },
      { id: "machines", met: true },
    ]);
    const p99 = (r as Extract<LabResult, { ok: true }>).p99!;
    expect(checkGoals(ref, recipe, r, { p99Ms: p99, machines: 8 }).find((g) => g.id === "p99")!.met).toBe(false);
    const start = d({ app: 1, db: 1 }, ["users>app", "app>db"]);
    expect(checkGoals(start, recipe, evaluate(start, recipe), goals).map((g) => g.met)).toEqual([false, false, true]);
    const broken = d({ app: 1, db: 1 }, ["app>db"]);
    expect(checkGoals(broken, recipe, evaluate(broken, recipe), goals)).toEqual([]);
  });

  it("fails one machine down at the only load balancer, a balancer-less app server, too few app servers, a single-machine shard, and the only cache when misses need it", () => {
    expect(down(d({ lb: 1, app: 3, db: 1 }, LB))).toEqual({ met: false, detail: "With the only load balancer down: users can't get in." });
    expect(down(d({ app: 4, db: 2 }, ["users>app", "app>db"]), { reads: 1000, writes: 100, hitRate: 0 })).toEqual({ met: false, detail: "With an app server down: nothing moves users off it without a load balancer." });
    expect(down(d({ lb: 2, app: 3, db: 2 }, LB))).toEqual({ met: false, detail: "With one app server down: App server 113% busy." });
    expect(down(d({ lb: 2, app: 4, db: 1 }, LB))).toEqual({ met: false, detail: "With one database machine down: part of the data has no machine left." });
    expect(down(d({ lb: 2, app: 9, db: [3, 1] }, LB), { reads: 1000, writes: 10000, hitRate: 0 })).toEqual({ met: false, detail: "With one database machine down: part of the data has no machine left." });
    expect(down(d({ lb: 2, app: 2, db: 2 }, LB), { reads: 500, writes: 100, hitRate: 0 })).toEqual({ met: true });
    const viaCache = d({ lb: 2, app: 6, cache: 1, db: 2 }, ["users>lb", "lb>app", "app>cache", "cache>db"]);
    expect(down(viaCache, recipe, 50)).toEqual({ met: false, detail: "With the only cache machine down: requests have no way to the database." });
  });

  it("passes one machine down for the payments lesson design, where the worst is app servers 75% busy", () => {
    const ref = d({ lb: 2, app: 4, db: 2 }, LB);
    expect(down(ref)).toEqual({ met: true });
    const worst = evaluate(d({ lb: 2, app: 3, db: 2 }, LB), payments);
    expect(worst.ok && worst.parts.app!.busy).toBeCloseTo(0.75, 6);
  });

  it("reports p99 when one machine down is slow but nothing is overloaded", () => {
    // Three app servers at 1,200 a second each: with one down, two run 94% busy, and p99 roughly doubles.
    const x = d({ lb: 2, app: 3, db: 2 }, LB);
    const t = { reads: 2700, writes: 300, hitRate: 0 };
    const r = down(x, t, 35);
    expect(r.met).toBe(false);
    expect(r.detail).toMatch(/^With one app server down: p99 \d+ ms\.$/);
  });

  it("ignores a machine down on a part that isn't on the request path", () => {
    // A lone balancer Users don't use, and a lone cache the app servers don't use.
    const x = d({ lb: 1, app: 4, cache: 1, db: 2 }, ["users>app", "app>db"]);
    const t = { reads: 1000, writes: 100, hitRate: 0.5 };
    expect(down(x, t).detail).toBe("With an app server down: nothing moves users off it without a load balancer.");
    const y = d({ lb: 2, app: 4, cache: 1, db: 2 }, ["users>lb", "lb>app", "app>db"]);
    expect(down(y, t)).toEqual({ met: true });
  });

  it("lowers the hit rate by a downed cache machine's share", () => {
    // Two cache machines at a 90% hit rate: with one down, 45% of reads are answered and the rest reach the database.
    const x = d({ lb: 2, app: 6, cache: 2, db: 2 }, ["users>lb", "lb>app", "app>cache", "app>db"]);
    const t = { reads: 6000, writes: 300, hitRate: 0.9 };
    // Database replica: (6,000 × 55%) = 3,300 a second, 66% busy: still fine, so the goal holds.
    expect(down(x, t, 50)).toEqual({ met: true });
    const tight = { reads: 9000, writes: 300, hitRate: 0.9 };
    // At 9,000 reads, 55% misses is 4,950 a second on the one replica plus... it's over 99% busy or more.
    const r = down(d({ lb: 2, app: 8, cache: 2, db: 2 }, ["users>lb", "lb>app", "app>cache", "app>db"]), tight, 50);
    expect(r.met).toBe(false);
    expect(r.detail).toMatch(/^With one cache machine down: /);
  });

  it("fails fresh reads through a cache, even at a 0% hit rate, and through read replicas; passes with shards of one machine", () => {
    const t = { reads: 6000, writes: 2000, hitRate: 0.8 };
    const cache = d({ lb: 1, app: 6, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]);
    expect(freshReads(cache, evaluate(cache, t))).toEqual({ met: false, detail: "Some reads come from a cache, which can be a moment behind" });
    const zero = { reads: 6000, writes: 0, hitRate: 0 };
    expect(freshReads(cache, evaluate(cache, zero)).met).toBe(false);
    const replicas = d({ lb: 1, app: 7, db: 3 }, LB);
    expect(freshReads(replicas, evaluate(replicas, t))).toEqual({ met: false, detail: "Some reads come from read replicas, which can be a moment behind" });
    const shards = d({ lb: 1, app: 6, db: [2, 1] }, LB);
    expect(freshReads(shards, evaluate(shards, t))).toEqual({ met: true });
  });

  it("lists the goals in the spec's order, with the optional ones only when the challenge has them", () => {
    const x = d({ lb: 2, app: 4, db: [2, 1] }, LB);
    const r = evaluate(x, payments);
    expect(checkGoals(x, payments, r, { p99Ms: 35, machines: 8, oneDown: true, freshReads: true }).map((g) => g.id)).toEqual(["served", "p99", "oneDown", "fresh", "machines"]);
    expect(checkGoals(x, payments, r, { p99Ms: 35, machines: 8, freshReads: true }).map((g) => g.id)).toEqual(["served", "p99", "fresh", "machines"]);
    const g = checkGoals(x, payments, r, { p99Ms: 35, machines: 8, oneDown: true });
    expect(g.find((c) => c.id === "oneDown")).toEqual({ id: "oneDown", met: false, detail: "With one database machine down: part of the data has no machine left." });
  });

  it("points back to every machine up when the design already fails there", () => {
    const x = d({ lb: 2, app: 1, db: 2 }, LB);
    expect(down(x)).toEqual({ met: false, detail: "It doesn't hold with every machine up yet, so it can't with one down." });
    const slow = d({ lb: 2, app: 3, db: 2 }, LB);
    expect(down(slow, { reads: 4300, writes: 300, hitRate: 0 }, 35).detail).toBe("It doesn't hold with every machine up yet, so it can't with one down.");
  });
});

describe("Design Lab goals for the new parts", () => {
  const emails = { reads: 2500, writes: 500, hitRate: 0, job: { ms: 40, noun: "email" } };
  const goals = { p99Ms: 35, machines: 9 };
  const queued = (workers: number) => d({ lb: 1, app: 3, db: 1, queue: 1, workers }, ["users>lb", "lb>app", "app>db", "app>queue", "queue>workers"]);

  it("adds every job done after p99 when the challenge has a job, with the falling-behind detail", () => {
    const behind = queued(2);
    expect(checkGoals(behind, emails, evaluate(behind, emails), goals)).toEqual([
      { id: "served", met: true },
      { id: "p99", met: true },
      { id: "jobs", met: false, detail: "Workers fall behind: 125% busy, so the queue grows without end" },
      { id: "machines", met: true },
    ]);
    const ref = queued(3);
    expect(checkGoals(ref, emails, evaluate(ref, emails), goals).map((g) => [g.id, g.met])).toEqual([
      ["served", true],
      ["p99", true],
      ["jobs", true],
      ["machines", true],
    ]);
    expect(checkGoals(ref, recipe, evaluate(ref, recipe), { p99Ms: 50, machines: 9 }).some((g) => g.id === "jobs")).toBe(false);
  });

  it("follows served for a job done inline", () => {
    const few = d({ lb: 1, app: 2, db: 1 }, LB);
    expect(checkGoals(few, emails, evaluate(few, emails), goals).find((g) => g.id === "jobs")).toEqual({ id: "jobs", met: false });
    const many = d({ lb: 1, app: 5, db: 1 }, LB);
    expect(checkGoals(many, emails, evaluate(many, emails), goals).find((g) => g.id === "jobs")).toEqual({ id: "jobs", met: true });
  });

  it("treats a gateway like a load balancer with one machine down, and skips the queue and workers", () => {
    const flood = { reads: 2000, writes: 400, hitRate: 0, flood: 20000 };
    const gw = (n: number) => {
      const x = d({ gateway: n, app: 3, db: 2 }, ["users>gateway", "gateway>app", "app>db"]);
      return { ...x, parts: x.parts.map((p) => (p.kind === "gateway" ? { ...p, limit: true } : p)) };
    };
    expect(down(gw(1), { reads: 2000, writes: 400, hitRate: 0 })).toEqual({ met: false, detail: "With the only API gateway down: users can't get in." });
    expect(down(gw(2), flood)).toEqual({ met: false, detail: "With one API gateway down: API gateway 112% busy." });
    expect(down(gw(3), flood)).toEqual({ met: true });
    const q = d({ lb: 2, app: 4, db: 2, queue: 1, workers: 3 }, ["users>lb", "lb>app", "app>db", "app>queue", "queue>workers"]);
    expect(down(q, emails)).toEqual({ met: true });
  });

  it("fails every job done without a detail when orders fail before the queue", () => {
    const x = d({ app: 1, db: 1, queue: 1, workers: 3 }, ["users>app", "app>db", "app>queue", "queue>workers"]);
    const emails = { reads: 2500, writes: 500, hitRate: 0, job: { ms: 40, noun: "email" } };
    expect(checkGoals(x, emails, evaluate(x, emails), { p99Ms: 35, machines: 9 }).find((g) => g.id === "jobs")).toEqual({ id: "jobs", met: false });
  });

  it("writes goal details with a thousands comma", () => {
    const x = d({ lb: 1, app: 8, db: 2, queue: 1, workers: 1 }, ["users>lb", "lb>app", "app>db", "app>queue", "queue>workers"]);
    const t = { reads: 2500, writes: 500, hitRate: 0, job: { ms: 200, noun: "email" } };
    // 500 emails × 200 ms on 8 workers = 12.5 times what one machine can do.
    expect(checkGoals(x, t, evaluate(x, t), { p99Ms: 35, machines: 20 }).find((g) => g.id === "jobs")).toEqual({ id: "jobs", met: false, detail: "Workers fall behind: 1,250% busy, so the queue grows without end" });
  });
});

