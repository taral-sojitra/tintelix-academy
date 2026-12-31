import { apiFlood, orderEmails, partnerBreaker, recipeRush, SLOTS, WORLD, BOX } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { loadSave } from "./saved";
import { addPart, hasKind, movePart, normalise, removePart, sameDesign, sameLayout, setBreaker, setLimit, setMachines, setPartner, setShards, toggleLink } from "./design";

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

  const part = (d: LabDesign, id: string) => d.parts.find((p) => p.id === id);

  it("switches a gateway's limit and an app server's breaker, and no other part's", () => {
    const g = addPart(start, "gateway");
    const on = setLimit(g, "gateway", true);
    expect(part(on, "gateway")!.limit).toBe(true);
    expect(setLimit(on, "gateway", true)).toBe(on);
    expect("limit" in part(setLimit(on, "gateway", false), "gateway")!).toBe(false);
    expect(setLimit(g, "app", true)).toBe(g);
    const b = setBreaker(start, "app", true);
    expect(part(b, "app")!.breaker).toBe(true);
    expect("breaker" in part(setBreaker(b, "app", false), "app")!).toBe(false);
    expect(setBreaker(g, "gateway", true)).toBe(g);
    expect(setBreaker(start, "db", true)).toBe(start);
  });

  it("never removes or adds the partner, and keeps it at no machines", () => {
    const s = partnerBreaker.start;
    expect(removePart(s, "partner")).toBe(s);
    expect(addPart(start, "partner")).toBe(start);
    expect(setMachines(s, "partner", 3)).toBe(s);
    expect(toggleLink(s, "app", "partner").links).not.toContainEqual({ from: "app", to: "partner" });
    expect(toggleLink(toggleLink(s, "app", "partner"), "app", "partner").links).toContainEqual({ from: "app", to: "partner" });
  });

  it("normalises a save to the challenge: drops parts it doesn't offer, puts the partner back, keeps the switches only where they belong", () => {
    const fit = (raw: unknown, c: typeof recipeRush) => normalise(raw, c.start, { shards: c.shards === true, parts: c.parts ?? ["lb", "app", "cache", "db"], partner: !!c.traffic.partner });
    const emails = JSON.parse(JSON.stringify(orderEmails.reference)) as LabDesign;
    const onRecipe = fit(emails, recipeRush);
    expect(onRecipe.parts.map((p) => p.kind).sort()).toEqual(["app", "db", "lb", "users"]);
    expect(linkIds(onRecipe)).toEqual(["app>db", "lb>app", "users>lb"]);
    expect(fit(emails, orderEmails)).toEqual(orderEmails.reference);
    // A save from before the partner was there, and one with the partner moved and given machines.
    const noPartner = { parts: [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }, { id: "app", kind: "app", machines: 3, breaker: true, x: 436, y: 174 }, { id: "db", kind: "db", machines: 1, ...SLOTS.db }], links: [{ from: "users", to: "app" }, { from: "app", to: "db" }] };
    const back = fit(noPartner, partnerBreaker);
    expect(part(back, "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
    expect(part(back, "app")!.breaker).toBe(true);
    const moved = { ...noPartner, parts: [...noPartner.parts, { id: "partner", kind: "partner", machines: 3, x: 700, y: 20 }] };
    expect(part(fit(moved, partnerBreaker), "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, x: 700, y: 20 });
    // The partner, the breaker and a misplaced limit go where the challenge has no partner or gateway.
    const elsewhere = fit({ ...moved, parts: moved.parts.map((p) => (p.kind === "db" ? { ...p, limit: true } : p)) }, apiFlood);
    expect(part(elsewhere, "partner")).toBeUndefined();
    expect("breaker" in part(elsewhere, "app")!).toBe(false);
    expect("limit" in part(elsewhere, "db")!).toBe(false);
    const gw = JSON.parse(JSON.stringify(apiFlood.reference)) as LabDesign;
    expect(part(fit(gw, apiFlood), "gateway")!.limit).toBe(true);
    expect(part(fit(gw, recipeRush), "gateway")).toBeUndefined();
  });

  it("keeps a put-back partner linked from the app servers when the save already had that link", () => {
    const fit = (raw: unknown) => normalise(raw, partnerBreaker.start, { parts: partnerBreaker.parts ?? ["lb", "app", "cache", "db"], partner: true });
    const parts = [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }, { id: "app", kind: "app", machines: 3, x: 436, y: 174 }, { id: "db", kind: "db", machines: 1, ...SLOTS.db }];
    // A hand-edited link or a damaged save: the partner's box is gone, its link is still there.
    const linked = fit({ parts, links: [{ from: "users", to: "app" }, { from: "app", to: "db" }, { from: "app", to: "partner" }] });
    expect(linkIds(linked)).toContain("app>partner");
    const unlinked = fit({ parts, links: [{ from: "users", to: "app" }, { from: "app", to: "db" }] });
    expect(linkIds(unlinked)).toContain("app>partner");
  });

  it("counts the switches as a difference", () => {
    const g = addPart(start, "gateway");
    expect(sameDesign(g, setLimit(g, "gateway", true))).toBe(false);
    expect(sameDesign(start, setBreaker(start, "app", true))).toBe(false);
    expect(sameDesign(start, setBreaker(setBreaker(start, "app", true), "app", false))).toBe(true);
  });

  it("loads a save fitted to its challenge", async () => {
    const store = { getPref: async () => ({ design: orderEmails.reference, passed: false, touched: true }), setPref: async () => {} } as unknown as Parameters<typeof loadSave>[0];
    const onPartner = await loadSave(store, partnerBreaker);
    expect(onPartner.design.parts.map((p) => p.kind).sort()).toEqual(["app", "db", "lb", "partner", "users"]);
    expect((await loadSave(store, orderEmails)).design).toEqual(orderEmails.reference);
  });

  it("setPartner adds the partner and its link from app servers, and removes both with the breaker", () => {
    const on = setPartner(start, true);
    expect(part(on, "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
    expect(linkIds(on)).toContain("app>partner");
    expect(setPartner(on, true)).toBe(on);
    const noApp = setPartner(removePart(start, "app"), true);
    expect(part(noApp, "partner")).toBeTruthy();
    expect(noApp.links.some((l) => l.to === "partner")).toBe(false);
    const off = setPartner(setBreaker(on, "app", true), false);
    expect(part(off, "partner")).toBeUndefined();
    expect(off.links.some((l) => l.to === "partner")).toBe(false);
    expect("breaker" in part(off, "app")!).toBe(false);
    expect(setPartner(start, false)).toBe(start);
  });

  it("puts a missing partner back linked from the app servers", () => {
    const back = normalise(start, start, { parts: ["lb", "app", "db"], partner: true });
    expect(part(back, "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
    expect(linkIds(back)).toContain("app>partner");
    const noApp = normalise(removePart(start, "app"), start, { parts: ["lb", "app", "db"], partner: true });
    expect(noApp.links.some((l) => l.to === "partner")).toBe(false);
    // A partner that was there keeps the links it had, even with its link turned off.
    const off = toggleLink(partnerBreaker.start, "app", "partner");
    expect(linkIds(normalise(off, start, { parts: ["lb", "app", "db"], partner: true }))).not.toContain("app>partner");
  });
});
