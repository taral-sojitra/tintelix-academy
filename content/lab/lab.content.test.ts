import { LabChallenge, type LabDesign, type LabPartKind } from "@tintelix/schema";
import { components, getLesson } from "../index";
import { BOX, checkGoals, evaluate, getLabChallenge, labChallenges, PARTS, recipeRush, SLOTS, WORLD, type LabResult } from "./index";

/** A design from machine counts (0 leaves a kind out) and links written "from>to". */
function d(machines: Partial<Record<LabPartKind, number>>, links: string[]): LabDesign {
  const parts = [{ id: "users", kind: "users" as const, machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [LabPartKind, number][]) if (n) parts.push({ id: kind, kind: kind as never, machines: n, ...SLOTS[kind] });
  return { parts, links: links.map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })) };
}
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

  it("uses only parts with a Components page", () => {
    const ids = new Set(components.map((c) => c.id));
    for (const p of Object.values(PARTS)) expect(ids.has(p.component), p.component).toBe(true);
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
});
