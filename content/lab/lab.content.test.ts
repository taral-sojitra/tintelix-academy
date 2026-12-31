import { LabChallenge, type LabDesign, type LabPartKind } from "@tintelix/schema";
import { components, getLesson } from "../index";
import { apiFlood, BOX, checkGoals, deliveryTracking, evaluate, examResults, getLabChallenge, labChallenges, offeredParts, orderEmails, partnerBreaker, paymentsFailover, PARTS, recipeRush, SLOTS, walletFresh, WORLD, type LabResult } from "./index";

/** A design from machine counts (0 leaves a kind out, but a listed partner is always in; `db: [shards, machines]` shards it) and links written "from>to". */
function d(machines: Partial<Record<Exclude<LabPartKind, "db">, number>> & { db?: number | [number, number] }, links: string[], set: { limit?: boolean; breaker?: boolean } = {}): LabDesign {
  const parts: LabDesign["parts"] = [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [LabPartKind, number | [number, number]][]) {
    if (!n && kind !== "partner") continue;
    if (kind === "gateway" && set.limit) parts.push({ id: kind, kind, machines: n as number, limit: true, ...SLOTS[kind] });
    else if (kind === "app" && set.breaker) parts.push({ id: kind, kind, machines: n as number, breaker: true, ...SLOTS[kind] });
    else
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

  it("lists the eight challenges in module order", () => {
    expect(labChallenges.map((c) => c.id)).toEqual(["exam-results", "payments-failover", "recipe-rush", "delivery-tracking", "wallet-fresh", "order-emails", "api-flood", "partner-breaker"]);
  });

  it("offers each challenge the spec's parts", () => {
    expect(Object.fromEntries(labChallenges.map((c) => [c.id, offeredParts(c)]))).toEqual({
      "exam-results": ["lb", "app", "cache", "db"],
      "payments-failover": ["lb", "app", "cache", "db"],
      "recipe-rush": ["lb", "app", "cache", "db"],
      "delivery-tracking": ["lb", "app", "cache", "db"],
      "wallet-fresh": ["lb", "app", "cache", "db"],
      "order-emails": ["lb", "app", "db", "queue", "workers"],
      "api-flood": ["lb", "gateway", "app", "db"],
      "partner-breaker": ["lb", "app", "db"],
    });
  });

  it("starts the partner challenge with the partner linked from the app server", () => {
    const partner = partnerBreaker.start.parts.find((p) => p.kind === "partner")!;
    expect(partner).toMatchObject({ id: "partner", machines: 0, ...SLOTS.partner });
    expect(partnerBreaker.start.links).toContainEqual({ from: "app", to: "partner" });
    for (const c of labChallenges) if (c !== partnerBreaker) expect(c.start.parts.some((p) => p.kind === "partner"), c.id).toBe(false);
  });

  const Q = ["users>lb", "lb>app", "app>db", "app>queue", "queue>workers"];

  it("order confirmations: a queue and workers keep the email off the request path", () => {
    const t = orderEmails.traffic;
    expect(orderEmails.goals).toEqual({ p99Ms: 35, machines: 9 });
    const ref = ok(evaluate(orderEmails.reference, t));
    expect(ref.p99).toBeGreaterThanOrEqual(20);
    expect(ref.p99).toBeLessThanOrEqual(32);
    expect(ref.machines).toBe(9);
    expect(ref.parts.workers!.busy).toBeCloseTo(500 * 40 / 24000, 9);
    expect(goalsOf(orderEmails, orderEmails.reference)).toEqual({ served: true, p99: true, jobs: true, machines: true });
    expect(ok(evaluate(d({ lb: 1, app: 7, db: 1 }, LB), t)).p99).toBeGreaterThan(100);
    expect(goalsOf(orderEmails, d({ lb: 1, app: 3, db: 1, queue: 1, workers: 2 }, Q))).toEqual({ served: true, p99: true, jobs: false, machines: true });
    const twoApps = ok(evaluate(d({ lb: 1, app: 2, db: 1, queue: 1, workers: 3 }, Q), t));
    expect(twoApps.parts.app!.busy).toBeCloseTo(0.9375, 9);
    expect(twoApps.p99).toBeGreaterThan(35);
  });

  it("public API: a gateway with its limit on keeps the flood off the app servers", () => {
    const t = apiFlood.traffic;
    expect(apiFlood.goals).toEqual({ p99Ms: 35, machines: 5 });
    const ref = ok(evaluate(apiFlood.reference, t));
    expect(ref.p99).toBeGreaterThanOrEqual(20);
    expect(ref.p99).toBeLessThan(35);
    expect(ref.machines).toBe(5);
    expect(ref.flood).toEqual({ offered: 20000, passed: 100, refused: 19900 });
    expect(ok(evaluate(d({ lb: 1, app: 2, db: 1 }, LB), t)).parts.app!.busy).toBeCloseTo(7, 9);
    expect(ok(evaluate(d({ gateway: 2, app: 2, db: 1 }, ["users>gateway", "gateway>app", "app>db"]), t)).parts.app!.busy).toBeCloseTo(7, 9);
    expect(ok(evaluate(d({ gateway: 1, app: 3, db: 1 }, ["users>gateway", "gateway>app", "app>db"], { limit: true }), t)).parts.gateway!.busy).toBeCloseTo(1.12, 9);
  });

  it("checkout: the breaker stops a slow partner tying up every app server", () => {
    const t = partnerBreaker.traffic;
    expect(partnerBreaker.goals).toEqual({ p99Ms: 35, machines: 5 });
    const ref = ok(evaluate(partnerBreaker.reference, t));
    expect(ref.p99).toBeGreaterThanOrEqual(20);
    expect(ref.p99).toBeLessThanOrEqual(32);
    expect(ref.machines).toBe(5);
    expect(ref.fallback).toBeCloseTo(500, 9);
    const P = ["users>lb", "lb>app", "app>db", "app>partner"];
    expect(ok(evaluate(d({ lb: 1, app: 3, db: 1, partner: 0 }, P), t)).parts.app!.busy).toBeCloseTo(1015000 / 24000, 9);
    expect(ok(evaluate(d({ lb: 1, app: 20, db: 1, partner: 0 }, P), t)).parts.app!.busy).toBeCloseTo(1015000 / 160000, 9);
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
    // Every front door / app server / cache / queue / workers / database / shard count / switch the challenge offers that fits the limit, wired the usual way.
    interface M {
      lb: number;
      gateway: number;
      limit: boolean;
      app: number;
      cache: number;
      queue: number;
      workers: number;
      db: number;
      shards: number;
      breaker: boolean;
    }
    const idea: Record<string, (m: M) => boolean> = {
      "exam-results": (m) => m.app >= 5 && m.db >= 3,
      "payments-failover": (m) => m.lb >= 2 && m.db >= 2,
      "recipe-rush": (m) => m.lb >= 1 && m.cache >= 1,
      "delivery-tracking": (m) => m.shards >= 3,
      "wallet-fresh": (m) => m.cache === 0 && m.db === 1 && m.shards >= 2,
      "order-emails": (m) => m.queue >= 1 && m.workers >= 1,
      "api-flood": (m) => m.gateway >= 1 && m.limit,
      "partner-breaker": (m) => m.breaker,
    };
    const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
    for (const c of labChallenges) {
      const passes: string[] = [];
      let good = 0;
      const limit = c.goals.machines;
      const offers = (k: LabPartKind) => offeredParts(c).includes(k);
      const fronts = [
        { lb: 0, gateway: 0, limit: false },
        ...(offers("lb") ? [1, 2].map((lb) => ({ lb, gateway: 0, limit: false })) : []),
        ...(offers("gateway") ? [1, 2, 3].flatMap((gateway) => [false, true].map((on) => ({ lb: 0, gateway, limit: on }))) : []),
      ];
      for (const f of fronts)
        for (const cache of offers("cache") ? [0, 1] : [0])
          for (const queue of offers("queue") ? [0, 1] : [0])
            for (const workers of offers("workers") ? upTo(6) : [0])
              for (const breaker of c.traffic.partner ? [false, true] : [false])
                for (let db = 1; db <= 6; db++)
                  for (let shards = 1; shards <= (c.shards ? 8 : 1); shards++)
                    for (let app = 1; f.lb + f.gateway + app + cache + queue + workers + db * shards <= limit; app++) {
                      const front = f.lb ? "lb" : f.gateway ? "gateway" : null;
                      const links = [front ? `users>${front}` : "users>app", ...(front ? [`${front}>app`] : []), ...(cache ? ["app>cache"] : []), "app>db", ...(queue ? ["app>queue", "queue>workers"] : []), ...(c.traffic.partner ? ["app>partner"] : [])];
                      const x = d({ lb: f.lb, gateway: f.gateway, app, cache, queue, workers, db: shards > 1 ? [shards, db] : db, ...(c.traffic.partner ? { partner: 0 } : {}) }, links, { limit: f.limit, breaker });
                      const r = evaluate(x, c.traffic, { samples: 4000 });
                      if (!r.ok || r.served < r.offered - 1e-9) continue;
                      const m: M = { ...f, app, cache, queue, workers, db, shards, breaker };
                      if (!checkGoals(x, c.traffic, evaluate(x, c.traffic), c.goals).every((g) => g.met)) continue;
                      if (idea[c.id]!(m)) good++;
                      else passes.push(JSON.stringify(m));
                    }
      expect(passes, c.id).toEqual([]);
      // The search reaches designs that do pass, so it isn't empty by mistake.
      expect(good, c.id).toBeGreaterThan(0);
    }
  }, 240000);
});
