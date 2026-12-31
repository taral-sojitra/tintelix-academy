import { LabChallenge, LabDesign } from "./lab";

const design = {
  parts: [
    { id: "users", kind: "users", machines: 0, x: 24, y: 174 },
    { id: "app", kind: "app", machines: 1, x: 436, y: 174 },
    { id: "db", kind: "db", machines: 1, x: 680, y: 278 },
  ],
  links: [
    { from: "users", to: "app" },
    { from: "app", to: "db" },
  ],
};

describe("Lab schemas", () => {
  it("accepts the recipe design shape and rejects an unknown kind or negative machines", () => {
    expect(LabDesign.safeParse(design).success).toBe(true);
    expect(LabDesign.safeParse({ ...design, parts: [...design.parts, { id: "q", kind: "cdn", machines: 1, x: 0, y: 0 }] }).success).toBe(false);
    expect(LabDesign.safeParse({ ...design, parts: [{ ...design.parts[1], machines: -1 }] }).success).toBe(false);
    const challenge = {
      id: "recipe-rush",
      title: "Recipe site: dinner rush",
      oneLine: "One line.",
      brief: ["A paragraph."],
      traffic: { reads: 6000, writes: 300, hitRate: 0.9 },
      goals: { p99Ms: 50, machines: 8 },
      start: design,
      reference: design,
      lessons: [{ subject: "system-design", slug: "caching" }],
    };
    expect(LabChallenge.safeParse(challenge).success).toBe(true);
    expect(LabChallenge.safeParse({ ...challenge, traffic: { ...challenge.traffic, hitRate: 1.5 } }).success).toBe(false);
  });

  it("accepts shards from 1 to 8 and the two new goals, and rejects 0 or 9 shards", () => {
    const db = { id: "db", kind: "db", machines: 1, x: 0, y: 0 };
    expect(LabDesign.safeParse({ parts: [{ ...db, shards: 3 }], links: [] }).success).toBe(true);
    expect(LabDesign.safeParse({ parts: [{ ...db, shards: 0 }], links: [] }).success).toBe(false);
    expect(LabDesign.safeParse({ parts: [{ ...db, shards: 9 }], links: [] }).success).toBe(false);
    const goals = LabChallenge.shape.goals;
    expect(goals.safeParse({ p99Ms: 35, machines: 8, oneDown: true, freshReads: true }).success).toBe(true);
    expect(goals.safeParse({ p99Ms: 35, machines: 8 }).success).toBe(true);
  });

  it("accepts the new kinds, switches, traffic fields and parts list", () => {
    const parts = ["gateway", "queue", "workers", "partner"].map((kind) => ({ id: kind, kind, machines: kind === "partner" ? 0 : 1, x: 0, y: 0 }));
    expect(LabDesign.safeParse({ parts: [...parts, { id: "g", kind: "gateway", machines: 2, limit: true, x: 0, y: 0 }, { id: "a", kind: "app", machines: 3, breaker: true, x: 0, y: 0 }], links: [] }).success).toBe(true);
    const traffic = LabChallenge.shape.traffic;
    expect(traffic.safeParse({ reads: 2500, writes: 500, hitRate: 0, job: { ms: 40, noun: "email" } }).success).toBe(true);
    expect(traffic.safeParse({ reads: 2000, writes: 400, hitRate: 0, flood: 20000 }).success).toBe(true);
    expect(traffic.safeParse({ reads: 2500, writes: 500, hitRate: 0, partner: { slowMs: 2000 } }).success).toBe(true);
    expect(traffic.safeParse({ reads: 2500, writes: 500, hitRate: 0, job: { ms: 0, noun: "email" } }).success).toBe(false);
    expect(LabChallenge.shape.parts.safeParse(["lb", "gateway", "app", "db"]).success).toBe(true);
    expect(LabChallenge.shape.parts.safeParse(["lb", "cdn"]).success).toBe(false);
  });
});
