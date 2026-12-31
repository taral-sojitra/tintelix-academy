import type { LabDesign, LabPartKind } from "@tintelix/schema";
import { evaluate, sampleMs, type LabResult } from "./model";
import { linkProblem, PARTS, SLOTS } from "./parts";

const traffic = { reads: 6000, writes: 300, hitRate: 0.9 };

/** A design from machine counts (0 leaves a kind out, but a listed partner is always in) and links written "from>to". */
function d(machines: Partial<Record<LabPartKind, number>>, links: string[]): LabDesign {
  const parts = [{ id: "users", kind: "users" as const, machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [LabPartKind, number][]) if (n || kind === "partner") parts.push({ id: kind, kind: kind as never, machines: n, ...SLOTS[kind] });
  return { parts, links: links.map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })) };
}
const ok = (r: LabResult) => {
  if (!r.ok) throw new Error(r.problem);
  return r;
};

const REFERENCE = d({ lb: 1, app: 5, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]);

describe("the part table and link rules", () => {
  it("gives each part the spec's capacity", () => {
    expect(PARTS.app.capacity).toBe(1600);
    expect(PARTS.lb.capacity).toBe(50000);
    expect(PARTS.cache.capacity).toBe(100000);
    expect(PARTS.db.capacity).toBe(5000);
  });

  it("gives the new parts the spec's capacity", () => {
    expect(PARTS.gateway.capacity).toBe(20000);
    expect(PARTS.queue.capacity).toBe(50000);
    expect(PARTS.workers.capacity).toBe(200);
    expect(PARTS.gateway.maxMachines).toBe(4);
    expect(PARTS.queue.maxMachines).toBe(4);
    expect(PARTS.workers.maxMachines).toBe(20);
    expect(PARTS.partner.maxMachines).toBe(0);
  });

  it("allows only the spec's links", () => {
    const all = d({ lb: 1, app: 1, cache: 1, db: 1 }, []);
    for (const l of ["users>lb", "users>app", "lb>app", "app>cache", "app>db", "cache>db"]) expect(linkProblem(all, ...(l.split(">") as [string, string])), l).toBeNull();
    const more = d({ gateway: 1, app: 1, db: 1, queue: 1, workers: 1, partner: 0 }, []);
    for (const l of ["users>gateway", "gateway>app", "app>queue", "queue>workers", "app>partner"]) expect(linkProblem(more, ...(l.split(">") as [string, string])), l).toBeNull();
    expect(linkProblem(more, "workers", "db")).toBe("Workers can't send to a database.");
    expect(linkProblem(more, "queue", "app")).toBe("A message queue can't send to app servers.");
    expect(linkProblem(more, "partner", "app")).toBe("The payment partner can't send to app servers.");
    expect(linkProblem(all, "cache", "lb")).toBe("A cache can't send to a load balancer.");
    expect(linkProblem(all, "db", "app")).toBe("A database can't send to app servers.");
    expect(linkProblem(all, "app", "users")).toBe("App servers can't send to users.");
    expect(linkProblem(all, "app", "app")).toBe("A part can't send to itself.");
  });
});

describe("the load model", () => {
  it("says why a design can't run, in the spec's order", () => {
    const problem = (x: LabDesign) => {
      const r = evaluate(x, traffic);
      return r.ok ? null : r.problem;
    };
    expect(problem(d({ app: 1, db: 1 }, ["app>db"]))).toBe("Users need a way in: connect them to a load balancer or an app server.");
    expect(problem(d({ lb: 1, app: 1, db: 1 }, ["users>lb", "app>db"]))).toBe("The load balancer has nowhere to send requests: connect it to app servers.");
    expect(problem(d({ lb: 1, db: 1 }, ["users>lb"]))).toBe("The load balancer has nowhere to send requests: connect it to app servers.");
    expect(problem(d({ app: 1, cache: 1 }, ["users>app", "app>cache"]))).toBe("Writes need a database: connect app servers, or the cache, to a database.");
    // With no app servers, the balancer's message is the one that shows: the old "Requests need app servers" never could.
    expect(problem(d({ lb: 1 }, ["users>lb"]))).toBe("The load balancer has nowhere to send requests: connect it to app servers.");
    expect(problem(d({ app: 1, db: 1 }, ["users>app"]))).toBe("Writes need a database: connect app servers, or the cache, to a database.");
  });

  it("spreads requests over every app machine behind a balancer, and onto one without", () => {
    const behind = ok(evaluate(d({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]), traffic));
    expect(behind.parts.app!.busy).toBeCloseTo(6300 / 8000, 6);
    expect(behind.parts.app!.idle).toBe(0);
    const direct = ok(evaluate(d({ app: 5, cache: 1, db: 1 }, ["users>app", "app>cache", "app>db"]), traffic));
    expect(direct.parts.app!.busy).toBeCloseTo(6300 / 1600, 6);
    expect(direct.parts.app!.idle).toBe(4);
  });

  it("sends cache misses and writes to the database", () => {
    const r = ok(evaluate(REFERENCE, traffic));
    expect(r.parts.db!.busy).toBeCloseTo(900 / 5000, 6);
    expect(r.parts.cache!.busy).toBeCloseTo(6000 / 100000, 6);
    expect(r.parts.lb!.busy).toBeCloseTo(6300 / 50000, 6);
  });

  it("splits a database into a primary for writes and replicas for reads", () => {
    const r = ok(evaluate(d({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]), traffic));
    expect(r.parts.db!.primary).toBeCloseTo(300 / 5000, 6);
    expect(r.parts.db!.replicas).toBeCloseTo(3000 / 5000, 6);
    expect(r.parts.db!.busy).toBeCloseTo(0.6, 6);
  });

  it("adds writes to the cache's load when they reach the database through it", () => {
    const r = ok(evaluate(d({ lb: 1, app: 5, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "cache>db"]), traffic));
    expect(r.parts.cache!.busy).toBeCloseTo(6300 / 100000, 6);
    expect(r.parts.db!.busy).toBeCloseTo(900 / 5000, 6);
  });

  it("turns away what an overloaded part can't take, and later parts see only what got through", () => {
    const r = ok(evaluate(d({ app: 1, db: 1 }, ["users>app", "app>db"]), traffic));
    expect(r.offered).toBe(6300);
    expect(r.parts.app!.busy).toBeCloseTo(6300 / 1600, 6);
    expect(r.served).toBeCloseTo(1600, 6);
    expect(r.parts.db!.busy).toBeCloseTo(1600 / 5000, 6);
    expect(r.p99).toBeNull();
    expect(r.overloaded).toEqual(["app"]);
    expect(r.busiest).toEqual({ id: "app", busy: r.parts.app!.busy });
    expect(r.classes.every((c) => c.failedAt === "app")).toBe(true);
  });

  it("samples a one-worker part's time with the M/M/1 p99", () => {
    let a = 1;
    const rand = () => {
      a = (a * 16807) % 2147483647;
      return a / 2147483647;
    };
    const xs = Array.from({ length: 50000 }, () => sampleMs(1, 10, 60, rand)).sort((x, y) => x - y);
    const p99 = xs[Math.floor(0.99 * xs.length)]!;
    // M/M/1 with mu = 100 and lambda = 60 a second: response time is exponential with rate 40.
    expect(p99 / ((Math.log(100) / 40) * 1000)).toBeGreaterThan(0.97);
    expect(p99 / ((Math.log(100) / 40) * 1000)).toBeLessThan(1.03);
  });

  it("gives the same p99 for the same design every time, and a higher one when busier", () => {
    const a = ok(evaluate(REFERENCE, traffic)).p99!;
    expect(ok(evaluate(REFERENCE, traffic)).p99).toBe(a);
    expect(Number.isInteger(a)).toBe(true);
    const busier = ok(evaluate(d({ lb: 1, app: 4, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]), traffic)).p99!;
    expect(busier).toBeGreaterThan(a);
  });

  it("counts every machine, connected or not, and never Users", () => {
    const r = ok(evaluate(d({ app: 5, cache: 2, db: 1 }, ["users>app", "app>db"]), traffic));
    expect(r.machines).toBe(8);
    expect(r.parts.cache!.onPath).toBe(false);
    expect(r.parts.cache!.busy).toBe(0);
    expect(r.parts.users).toBeUndefined();
  });

  it("gives only the database a primary and replicas", () => {
    const r = ok(evaluate(d({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]), traffic));
    expect(r.parts.app!.primary).toBeUndefined();
    expect(r.parts.lb!.replicas).toBeUndefined();
    expect(r.parts.db!.primary).toBeCloseTo(0.06, 6);
    const start = ok(evaluate(d({ app: 1, db: 2 }, ["users>app", "app>db"]), traffic));
    expect(start.parts.app!.primary).toBeUndefined();
  });

  const sharded = (x: LabDesign, shards: number) => ({ ...x, parts: x.parts.map((p) => (p.kind === "db" ? { ...p, shards } : p)) });
  const tracking = { reads: 1000, writes: 10000, hitRate: 0.5 };

  it("splits writes across shards' primaries, and reads across each shard's replicas", () => {
    const one = ok(evaluate(sharded(d({ lb: 1, app: 9, db: 1 }, ["users>lb", "lb>app", "app>db"]), 3), tracking));
    expect(one.parts.db!.busy).toBeCloseTo(11000 / 3 / 5000, 6);
    expect(one.parts.db!.primary).toBeUndefined();
    expect(one.parts.db!.shards).toBe(3);
    expect(one.machines).toBe(13);
    const two = ok(evaluate(sharded(d({ lb: 1, app: 9, db: 2 }, ["users>lb", "lb>app", "app>db"]), 3), tracking));
    expect(two.parts.db!.primary).toBeCloseTo(10000 / 3 / 5000, 6);
    expect(two.parts.db!.replicas).toBeCloseTo(1000 / 3 / 5000, 6);
    expect(two.machines).toBe(16);
    expect(two.p99).not.toBeNull();
  });

  it("takes one machine from one shard when a database machine is down", () => {
    const x = sharded(d({ lb: 1, app: 9, db: 2 }, ["users>lb", "lb>app", "app>db"]), 2);
    const down = ok(evaluate(x, tracking, { dbDown: true }));
    // The shard left with one machine takes its half of the reads and the writes.
    expect(down.parts.db!.busy).toBeCloseTo(11000 / 2 / 5000, 6);
    expect(down.overloaded).toEqual(["db"]);
    // Only that shard turns requests away: half of the database's requests reach it.
    expect(down.served).toBeCloseTo(11000 / 2 + 11000 / 2 / ((11000 / 2) / 5000), 6);
    const up = ok(evaluate(x, tracking));
    expect(up.parts.db!.primary).toBeCloseTo(5000 / 5000, 6);
  });

  it("treats a part with no shards as one shard", () => {
    const plain = ok(evaluate(REFERENCE, traffic));
    const one = ok(evaluate(sharded(REFERENCE, 1), traffic));
    expect(one.parts.db!.busy).toBe(plain.parts.db!.busy);
    expect(one.p99).toBe(plain.p99);
    expect(one.machines).toBe(plain.machines);
  });
});
