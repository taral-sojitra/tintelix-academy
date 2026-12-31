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
    expect(LabDesign.safeParse({ ...design, parts: [...design.parts, { id: "q", kind: "queue", machines: 1, x: 0, y: 0 }] }).success).toBe(false);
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
});
