import { recipeRush, SLOTS, WORLD, BOX } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { addPart, hasKind, movePart, normalise, removePart, sameDesign, sameLayout, setMachines, setShards, toggleLink } from "./design";

const start = recipeRush.start;
const linkIds = (d: LabDesign) => d.links.map((l) => `${l.from}>${l.to}`).sort();

describe("editing a Design Lab design", () => {
  it("adds a part at its slot, once per kind, and never a second Users", () => {
    const a = addPart(start, "cache");
    expect(a.parts.find((p) => p.id === "cache")).toEqual({ id: "cache", kind: "cache", machines: 1, ...SLOTS.cache });
    expect(addPart(a, "cache")).toBe(a);
    expect(addPart(a, "users")).toBe(a);
    expect(hasKind(a, "cache")).toBe(true);
    expect(hasKind(start, "lb")).toBe(false);
  });

  it("adds a part where it's dropped, kept inside the canvas", () => {
    expect(addPart(start, "lb", { x: 300, y: 40 }).parts.find((p) => p.kind === "lb")).toMatchObject({ x: 300, y: 40 });
    expect(addPart(start, "lb", { x: 2000, y: -50 }).parts.find((p) => p.kind === "lb")).toMatchObject({ x: WORLD.w - BOX.w, y: 0 });
  });

  it("moves a part, kept inside the canvas", () => {
    expect(movePart(start, "app", 500, 100).parts.find((p) => p.id === "app")).toMatchObject({ x: 500, y: 100 });
    expect(movePart(start, "app", -10, 9999).parts.find((p) => p.id === "app")).toMatchObject({ x: 0, y: WORLD.h - BOX.h });
  });

  it("clamps machines to 1..max for each kind", () => {
    const m = (d: LabDesign, id: string) => d.parts.find((p) => p.id === id)!.machines;
    expect(m(setMachines(start, "app", 5), "app")).toBe(5);
    expect(m(setMachines(start, "app", 0), "app")).toBe(1);
    expect(m(setMachines(start, "app", 99), "app")).toBe(20);
    expect(m(setMachines(start, "db", 9), "db")).toBe(6);
    expect(m(setMachines(start, "users", 3), "users")).toBe(0);
  });

  it("toggles a link the rules allow and ignores one they don't", () => {
    const c = addPart(start, "cache");
    const on = toggleLink(c, "app", "cache");
    expect(linkIds(on)).toEqual(["app>cache", "app>db", "users>app"]);
    expect(linkIds(toggleLink(on, "app", "cache"))).toEqual(["app>db", "users>app"]);
    expect(toggleLink(on, "cache", "app")).toBe(on);
    expect(toggleLink(on, "app", "app")).toBe(on);
  });

  it("keeps Users to one link: turning on the other turns the first off", () => {
    const lb = toggleLink(addPart(start, "lb"), "users", "lb");
    expect(linkIds(lb)).toEqual(["app>db", "users>lb"]);
    expect(linkIds(toggleLink(lb, "users", "app"))).toEqual(["app>db", "users>app"]);
  });

  it("removes a part with its links, but never Users", () => {
    const r = removePart(start, "app");
    expect(r.parts.map((p) => p.id)).toEqual(["users", "db"]);
    expect(r.links).toEqual([]);
    expect(removePart(start, "users")).toBe(start);
  });

  it("treats designs that differ only in position as the same", () => {
    expect(sameDesign(start, movePart(start, "app", 10, 10))).toBe(true);
    expect(sameDesign(start, setMachines(start, "app", 2))).toBe(false);
    expect(sameDesign(start, toggleLink(start, "app", "db"))).toBe(false);
    expect(sameDesign(start, { ...start, links: [...start.links].reverse() })).toBe(true);
  });

  it("normalises a saved design: keeps a good one, repairs Users' two links and out-of-range machines, drops links to missing parts, and falls back on anything unreadable", () => {
    const good = setMachines(addPart(start, "cache"), "app", 3);
    expect(normalise(JSON.parse(JSON.stringify(good)), start)).toEqual(good);
    const lb = addPart(start, "lb");
    const messy = {
      parts: [...lb.parts.map((p) => (p.id === "app" ? { ...p, machines: 50 } : p))],
      links: [{ from: "users", to: "app" }, { from: "users", to: "lb" }, { from: "app", to: "db" }, { from: "app", to: "cache" }, { from: "db", to: "app" }],
    };
    const n = normalise(messy, start);
    expect(n.parts.find((p) => p.id === "app")!.machines).toBe(20);
    expect(linkIds(n)).toEqual(["app>db", "users>lb"]);
    for (const bad of [null, "x", { parts: "no" }, { parts: [{ id: "q", kind: "queue", machines: 1, x: 0, y: 0 }], links: [] }, { parts: [{ id: "app", kind: "app", machines: 1, x: 0, y: 0 }], links: [] }, { parts: [...start.parts, { ...start.parts[1]!, id: "app2" }], links: [] }])
      expect(normalise(bad, start), JSON.stringify(bad)).toBe(start);
  });

  it("sets a database's shards within 1..8, and no other part's", () => {
    const sh = (d: LabDesign) => d.parts.find((p) => p.id === "db")!.shards;
    expect(sh(setShards(start, "db", 3))).toBe(3);
    expect(sh(setShards(start, "db", 0)) ?? 1).toBe(1);
    expect(sh(setShards(start, "db", 12))).toBe(8);
    expect(setShards(start, "app", 3)).toBe(start);
    expect(setShards(setShards(start, "db", 2), "db", 2).parts.find((p) => p.id === "db")!.shards).toBe(2);
  });

  it("normalises shards: keeps a database's, drops another part's, and reads a PR 1 save as one shard", () => {
    const saved = { parts: start.parts.map((p) => (p.kind === "db" ? { ...p, shards: 3 } : p.kind === "app" ? { ...p, shards: 2 } : p)), links: start.links };
    const n = normalise(saved, recipeRush.reference);
    expect(n.parts.find((p) => p.id === "db")!.shards).toBe(3);
    expect("shards" in n.parts.find((p) => p.id === "app")!).toBe(false);
    const old = normalise(JSON.parse(JSON.stringify(start)), recipeRush.reference);
    expect(old.parts.find((p) => p.id === "db")!.shards ?? 1).toBe(1);
    expect(normalise({ ...saved, parts: saved.parts.map((p) => (p.kind === "db" ? { ...p, shards: 9 } : p)) }, recipeRush.reference)).toBe(recipeRush.reference);
  });

  it("falls back when a part's id isn't its kind", () => {
    const bad = { parts: start.parts.map((p) => (p.kind === "db" ? { ...p, id: "cache" } : p)), links: [{ from: "users", to: "app" }, { from: "app", to: "cache" }] };
    expect(normalise(bad, recipeRush.reference)).toBe(recipeRush.reference);
  });

  it("counts shards as a difference, and positions only in sameLayout", () => {
    expect(sameDesign(start, setShards(start, "db", 2))).toBe(false);
    const moved = movePart(start, "app", 10, 10);
    expect(sameDesign(start, moved)).toBe(true);
    expect(sameLayout(start, moved)).toBe(false);
    expect(sameLayout(start, JSON.parse(JSON.stringify(start)))).toBe(true);
  });

  it("drops shards from a saved design when the challenge doesn't offer them", () => {
    const saved = { parts: start.parts.map((p) => (p.kind === "db" ? { ...p, shards: 3 } : p)), links: start.links };
    expect("shards" in normalise(saved, recipeRush.reference, { shards: false }).parts.find((p) => p.id === "db")!).toBe(false);
    expect(normalise(saved, recipeRush.reference, { shards: true }).parts.find((p) => p.id === "db")!.shards).toBe(3);
  });
});
