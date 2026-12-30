import { recipeRush, SLOTS, WORLD, BOX } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { addPart, hasKind, movePart, normalise, removePart, sameDesign, setMachines, toggleLink } from "./design";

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
});
