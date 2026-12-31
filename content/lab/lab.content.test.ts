import { LabChallenge, type LabDesign, type LabPartKind } from "@tintelix/schema";
import { components, getLesson } from "../index";
import { BOX, checkGoals, deliveryTracking, evaluate, examResults, getLabChallenge, labChallenges, paymentsFailover, PARTS, recipeRush, SLOTS, walletFresh, WORLD, type LabResult } from "./index";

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
const CACHED = ["users>lb", "lb>app", "app>cache", "app>db"];
const ok = (r: LabResult) => {
  if (!r.ok) throw new Error(r.problem);
  return r;
};

describe("Design Lab challenges", () => {
  it("every challenge passes its schema, with unique ids and part ids", () => {
    expect(labChallenges.length).toBeGreaterThan(0);
    expect(new Set(labChallenges.map((c) => c.id)).size).toBe(labChallenges.length);
    for (const c of labChallenges) {
      expect(LabChallenge.safeParse(c).success, c.id).toBe(true);
      for (const x of [c.start, c.reference]) expect(new Set(x.parts.map((p) => p.id)).size, c.id).toBe(x.parts.length);
      expect(getLabChallenge(c.id)).toBe(c);
    }
    expect(getLabChallenge("nope")).toBeUndefined();
  });

  it("every challenge's starting design fails and its reference passes every goal", () => {
    for (const c of labChallenges) {
      expect(checkGoals(c.start, c.traffic, evaluate(c.start, c.traffic), c.goals).every((g) => g.met), c.id).toBe(false);
      expect(checkGoals(c.reference, c.traffic, evaluate(c.reference, c.traffic), c.goals).every((g) => g.met), c.id).toBe(true);
    }
  });

  it("the recipe reference gets about 26 ms on 8 machines with app servers about 79% busy", () => {
    const r = ok(evaluate(recipeRush.reference, recipeRush.traffic));
    expect(r.p99).toBeGreaterThanOrEqual(20);
    expect(r.p99).toBeLessThanOrEqual(32);
    expect(r.machines).toBe(8);
    expect(r.parts.app!.busy).toBeCloseTo(0.7875, 6);
  });

  it("the recipe challenge's other designs get what the spec says", () => {
    const t = recipeRush.traffic;
    const goals = (x: LabDesign) => checkGoals(x, t, evaluate(x, t), recipeRush.goals).map((g) => g.met);
    const start = ok(evaluate(recipeRush.start, t));
    expect(start.overloaded).toEqual(["app"]);
    expect(start.parts.app!.busy).toBeCloseTo(3.9375, 6);
    // On offered traffic the database would be 126% busy too; it only sees what the app server got through.
    expect((t.reads + t.writes) / PARTS.db.capacity).toBeCloseTo(1.26, 6);
    const noCache = ok(evaluate(d({ lb: 1, app: 4, db: 1 }, ["users>lb", "lb>app", "app>db"]), t));
    expect(noCache.overloaded).toEqual(["db"]);
    expect(noCache.parts.db!.busy).toBeCloseTo(1.26, 6);
    const tight = ok(evaluate(d({ lb: 1, app: 4, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]), t));
    expect(tight.served).toBeCloseTo(6300, 6);
    expect(tight.parts.app!.busy).toBeCloseTo(0.984375, 6);
    expect(tight.p99).toBeGreaterThan(50);
    expect(goals(d({ lb: 1, app: 4, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]))).toEqual([true, false, true]);
    const replicas = ok(evaluate(d({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]), t));
    expect(replicas.p99).toBeLessThan(50);
    expect(replicas.machines).toBe(9);
    expect(goals(d({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]))).toEqual([true, true, false]);
    const noLb = ok(evaluate(d({ app: 5, cache: 1, db: 1 }, ["users>app", "app>cache", "app>db"]), t));
    expect(noLb.overloaded).toEqual(["app"]);
  });

  it("links each challenge to lessons that exist", () => {
    for (const c of labChallenges) for (const l of c.lessons) expect(getLesson(l.subject, l.slug), `${c.id}: ${l.slug}`).toBeDefined();
  });

  it("links every part to a page that exists", () => {
    const ids = new Set(components.map((c) => c.id));
    for (const p of Object.values(PARTS)) {
      const card = /^\/components#([a-z-]+)$/.exec(p.about);
      const lesson = /^\/([a-z-]+)\/([a-z-]+)$/.exec(p.about);
      if (card) expect(ids.has(card[1]!), p.about).toBe(true);
      else expect(lesson && getLesson(lesson[1]!, lesson[2]!), p.about).toBeTruthy();
    }
    expect(PARTS.queue.about).toBe("/components#message-broker");
    expect(PARTS.gateway.about).toBe("/system-design/api-gateway");
    expect(PARTS.workers.about).toBe("/system-design/message-queues");
    expect(PARTS.partner.about).toBe("/system-design/retries-and-circuit-breakers");
  });

  it("keeps every part on the canvas", () => {
    for (const c of labChallenges)
      for (const p of [...c.start.parts, ...c.reference.parts]) {
        expect(p.x >= 0 && p.x + BOX.w <= WORLD.w, `${c.id}: ${p.id}`).toBe(true);
        expect(p.y >= 0 && p.y + BOX.h <= WORLD.h, `${c.id}: ${p.id}`).toBe(true);
      }
    for (const s of Object.values(SLOTS)) expect(s.x + BOX.w <= WORLD.w && s.y + BOX.h <= WORLD.h).toBe(true);
  });

  it("puts a load balancer added with a click off the Users → App server wire, so it doesn't look connected", () => {
    const wireY = SLOTS.users.y + BOX.h / 2;
    expect(SLOTS.app.y + BOX.h / 2).toBe(wireY);
    expect(SLOTS.lb.y > wireY || SLOTS.lb.y + BOX.h < wireY).toBe(true);
  });

  it("lists the challenges in module order", () => {
    expect(labChallenges.map((c) => c.id)).toEqual(["exam-results", "payments-failover", "recipe-rush", "delivery-tracking", "wallet-fresh"]);
  });

  const goalsOf = (c: typeof recipeRush, x: LabDesign) => Object.fromEntries(checkGoals(x, c.traffic, evaluate(x, c.traffic), c.goals).map((g) => [g.id, g.met]));

  it("exam results: a cache answers nothing, and app servers near full double p99", () => {
    const t = examResults.traffic;
    expect(examResults.goals).toEqual({ p99Ms: 35, machines: 9 });
    const ref = ok(evaluate(examResults.reference, t));
    expect(ref.p99).toBeGreaterThanOrEqual(20);
    expect(ref.p99).toBeLessThanOrEqual(32);
    expect(ref.machines).toBe(9);
    const four = ok(evaluate(d({ lb: 1, app: 4, db: 3 }, LB), t));
    expect(four.parts.app!.busy).toBeCloseTo(0.9375, 6);
    expect(four.p99).toBeGreaterThan(35);
    const tworeplicas = ok(evaluate(d({ lb: 1, app: 5, db: 2 }, LB), t));
    expect(tworeplicas.parts.db!.replicas).toBeCloseTo(1.2, 6);
    expect(goalsOf(examResults, d({ lb: 1, app: 5, cache: 1, db: 3 }, CACHED))).toEqual({ served: true, p99: true, machines: false });
    expect(ok(evaluate(d({ lb: 1, app: 5, cache: 1, db: 3 }, CACHED), t)).parts.db!.replicas).toBeCloseTo(0.6, 6);
  });

  it("payments: the lesson's design keeps every goal with any one machine down, and the others say what breaks", () => {
    const t = paymentsFailover.traffic;
    expect(paymentsFailover.goals).toEqual({ p99Ms: 35, machines: 8, oneDown: true });
    expect(goalsOf(paymentsFailover, paymentsFailover.reference)).toEqual({ served: true, p99: true, oneDown: true, machines: true });
    const detail = (x: LabDesign) => checkGoals(x, t, evaluate(x, t), paymentsFailover.goals).find((g) => g.id === "oneDown")!.detail;
    expect(goalsOf(paymentsFailover, d({ lb: 1, app: 3, db: 1 }, LB))).toEqual({ served: true, p99: true, oneDown: false, machines: true });
    expect(detail(d({ lb: 1, app: 3, db: 1 }, LB))).toBe("With the only load balancer down: users can't get in.");
    expect(detail(d({ lb: 2, app: 3, db: 2 }, LB))).toBe("With one app server down: App server 113% busy.");
    expect(detail(d({ lb: 2, app: 4, db: 1 }, LB))).toBe("With one database machine down: part of the data has no machine left.");
  });

  it("delivery tracking: replicas and caches don't take writes, shards do", () => {
    const t = deliveryTracking.traffic;
    expect(deliveryTracking.goals).toEqual({ p99Ms: 35, machines: 13 });
    const ref = ok(evaluate(deliveryTracking.reference, t));
    expect(ref.machines).toBe(13);
    expect(ref.p99).toBeGreaterThanOrEqual(20);
    expect(ref.p99).toBeLessThanOrEqual(32);
    expect(ref.parts.db!.shards).toBe(3);
    const replicas = ok(evaluate(d({ lb: 1, app: 9, db: 3 }, LB), t));
    expect(replicas.parts.db!.primary).toBeCloseTo(2, 6);
    const two = ok(evaluate(d({ lb: 1, app: 9, db: [2, 1] }, LB), t));
    expect(two.parts.db!.busy).toBeCloseTo(1.1, 6);
    expect(goalsOf(deliveryTracking, d({ lb: 1, app: 9, cache: 1, db: [3, 1] }, CACHED))).toEqual({ served: true, p99: true, machines: false });
  });

  it("wallet: caches and replicas make reads stale, shards keep them fresh", () => {
    const t = walletFresh.traffic;
    expect(walletFresh.goals).toEqual({ p99Ms: 35, machines: 9, freshReads: true });
    const ref = ok(evaluate(walletFresh.reference, t));
    expect(ref.p99).toBeLessThan(35);
    expect(ref.machines).toBe(9);
    expect(goalsOf(walletFresh, walletFresh.reference)).toEqual({ served: true, p99: true, fresh: true, machines: true });
    expect(goalsOf(walletFresh, d({ lb: 1, app: 6, cache: 1, db: 1 }, CACHED))).toEqual({ served: true, p99: true, fresh: false, machines: true });
    expect(goalsOf(walletFresh, d({ lb: 1, app: 7, db: 3 }, LB))).toEqual({ served: true, p99: true, fresh: false, machines: false });
    expect(ok(evaluate(d({ lb: 1, app: 6, db: 1 }, LB), t)).parts.db!.busy).toBeCloseTo(1.6, 6);
  });

  it("offers shards only on the challenges that teach them", () => {
    expect(labChallenges.filter((c) => c.shards).map((c) => c.id)).toEqual(["delivery-tracking", "wallet-fresh"]);
  });

  it("passes no design within a challenge's machine limit that skips the idea it teaches", () => {
    // Every balancer / app server / cache / database / shard count that fits the limit, wired the usual way.
    const idea: Record<string, (m: { lb: number; app: number; cache: number; db: number; shards: number }) => boolean> = {
      "exam-results": (m) => m.app >= 5 && m.db >= 3,
      "payments-failover": (m) => m.lb >= 2 && m.db >= 2,
      "recipe-rush": (m) => m.lb >= 1 && m.cache >= 1,
      "delivery-tracking": (m) => m.shards >= 3,
      "wallet-fresh": (m) => m.cache === 0 && m.db === 1 && m.shards >= 2,
    };
    for (const c of labChallenges) {
      const passes: string[] = [];
      const limit = c.goals.machines;
      for (let lb = 0; lb <= 2; lb++)
        for (let cache = 0; cache <= 1; cache++)
          for (let db = 1; db <= 6; db++)
            for (let shards = 1; shards <= (c.shards ? 8 : 1); shards++)
              for (let app = 1; lb + app + cache + db * shards <= limit; app++) {
                const links = [lb ? "users>lb" : "users>app", ...(lb ? ["lb>app"] : []), ...(cache ? ["app>cache"] : []), "app>db"];
                const x = d({ lb, app, cache, db: shards > 1 ? [shards, db] : db }, links);
                const r = evaluate(x, c.traffic, { samples: 4000 });
                if (!r.ok || r.served < r.offered - 1e-9) continue;
                if (checkGoals(x, c.traffic, evaluate(x, c.traffic), c.goals).every((g) => g.met) && !idea[c.id]!({ lb, app, cache, db, shards })) passes.push(JSON.stringify({ lb, app, cache, db, shards }));
              }
      expect(passes, c.id).toEqual([]);
    }
  }, 240000);
});
