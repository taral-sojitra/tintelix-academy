import { BOX, linkProblem, PARTS, SLOTS, WORLD } from "@tintelix/content/lab";
import { LabDesign as DesignSchema, type LabDesign, type LabPartKind } from "@tintelix/schema";

/** Pure edits to a Design Lab design. Each returns the same design when nothing changes. */

const clampX = (x: number) => Math.round(Math.max(0, Math.min(WORLD.w - BOX.w, x)));
const clampY = (y: number) => Math.round(Math.max(0, Math.min(WORLD.h - BOX.h, y)));
/** Users and the payment partner stand for things outside the design: they have no machines. */
const clampMachines = (kind: LabPartKind, n: number) => (kind === "users" || kind === "partner" ? 0 : Math.max(1, Math.min(PARTS[kind].maxMachines, Math.round(n))));

const MAX_SHARDS = 8;
const clampShards = (n: number) => Math.max(1, Math.min(MAX_SHARDS, Math.round(n)));

export const hasKind = (d: LabDesign, kind: LabPartKind) => d.parts.some((p) => p.kind === kind);

/** Adds a part of `kind` (one per kind, never a second Users, never the partner) at its slot or where it was dropped. */
export function addPart(d: LabDesign, kind: LabPartKind, at?: { x: number; y: number }): LabDesign {
  if (kind === "users" || kind === "partner" || hasKind(d, kind)) return d;
  const { x, y } = at ?? SLOTS[kind];
  return { ...d, parts: [...d.parts, { id: kind, kind, machines: 1, x: clampX(x), y: clampY(y) }] };
}

export function movePart(d: LabDesign, id: string, x: number, y: number): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || (p.x === clampX(x) && p.y === clampY(y))) return d;
  return { ...d, parts: d.parts.map((q) => (q.id === id ? { ...q, x: clampX(x), y: clampY(y) } : q)) };
}

export function setMachines(d: LabDesign, id: string, n: number): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || clampMachines(p.kind, n) === p.machines) return d;
  return { ...d, parts: d.parts.map((q) => (q.id === id ? { ...q, machines: clampMachines(q.kind, n) } : q)) };
}

/** Splits a database into `n` shards (1–8); other parts have none. */
export function setShards(d: LabDesign, id: string, n: number): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || p.kind !== "db" || clampShards(n) === (p.shards ?? 1)) return d;
  return { ...d, parts: d.parts.map((q) => (q.id === id ? { ...q, shards: clampShards(n) } : q)) };
}

/** Turns a part's switch on or off: `kind` is the only kind that has it. */
function setSwitch(d: LabDesign, id: string, kind: LabPartKind, name: "limit" | "breaker", on: boolean): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || p.kind !== kind || !!p[name] === on) return d;
  return {
    ...d,
    parts: d.parts.map((q) => {
      if (q.id !== id) return q;
      const { [name]: _, ...rest } = q;
      return on ? { ...rest, [name]: true } : rest;
    }),
  };
}

/** An API gateway's rate limit: each client gets 100 a second. */
export const setLimit = (d: LabDesign, id: string, on: boolean) => setSwitch(d, id, "gateway", "limit", on);

/** App servers' circuit breaker on calls to the payment partner. */
export const setBreaker = (d: LabDesign, id: string, on: boolean) => setSwitch(d, id, "app", "breaker", on);

/**
 * Puts the payment partner on the canvas, at its slot and linked from the app servers if they're there;
 * or takes it away with its links and the app servers' breaker.
 */
export function setPartner(d: LabDesign, on: boolean): LabDesign {
  const there = hasKind(d, "partner");
  if (on === there) return d;
  if (on) {
    const withPartner: LabDesign = { ...d, parts: [...d.parts, { id: "partner", kind: "partner", machines: 0, ...SLOTS.partner }] };
    const app = d.parts.find((p) => p.kind === "app");
    return app ? toggleLink(withPartner, app.id, "partner") : withPartner;
  }
  const partner = d.parts.find((p) => p.kind === "partner")!;
  const off: LabDesign = { parts: d.parts.filter((p) => p !== partner), links: d.links.filter((l) => l.from !== partner.id && l.to !== partner.id) };
  return off.parts.reduce((x, p) => (p.kind === "app" ? setBreaker(x, p.id, false) : x), off);
}

/** Turns a link off when it's there, on when the rules allow it. Users send to one place only. */
export function toggleLink(d: LabDesign, from: string, to: string): LabDesign {
  if (d.links.some((l) => l.from === from && l.to === to)) return { ...d, links: d.links.filter((l) => !(l.from === from && l.to === to)) };
  if (linkProblem(d, from, to)) return d;
  const fromUsers = d.parts.find((p) => p.id === from)?.kind === "users";
  return { ...d, links: [...d.links.filter((l) => !(fromUsers && l.from === from)), { from, to }] };
}

export function removePart(d: LabDesign, id: string): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || p.kind === "users" || p.kind === "partner") return d;
  return { parts: d.parts.filter((q) => q.id !== id), links: d.links.filter((l) => l.from !== id && l.to !== id) };
}

const key = (d: LabDesign) =>
  JSON.stringify([
    d.parts.map((p) => `${p.id}:${p.kind}:${p.machines}:${p.shards ?? 1}:${p.limit ? "limit" : ""}:${p.breaker ? "breaker" : ""}`).sort(),
    d.links.map((l) => `${l.from}>${l.to}`).sort(),
  ]);

/** The same parts, machines, shards, switches and links, wherever the boxes sit. */
export const sameDesign = (a: LabDesign, b: LabDesign) => key(a) === key(b);

const place = (d: LabDesign) => JSON.stringify(d.parts.map((p) => `${p.id}@${p.x},${p.y}`).sort());

/** The same design with every box in the same place: Start over has nothing to undo. */
export const sameLayout = (a: LabDesign, b: LabDesign) => sameDesign(a, b) && place(a) === place(b);

/**
 * A saved design made safe to use: repaired where it can be, otherwise `fallback`. Given the challenge's
 * `parts`, only those kinds stay (with Users); given `partner`, the payment partner is put back where
 * the challenge has one and dropped where it hasn't. Shards stay only where the challenge offers them,
 * the rate limit only on a gateway, and the breaker only on app servers in a challenge with a partner.
 */
export function normalise(raw: unknown, fallback: LabDesign, opts: { shards?: boolean; parts?: LabPartKind[]; partner?: boolean } = {}): LabDesign {
  const allowShards = opts.shards ?? true;
  const allowBreaker = opts.partner ?? true;
  const parsed = DesignSchema.safeParse(raw);
  if (!parsed.success) return fallback;
  const kinds = parsed.data.parts.map((p) => p.kind);
  // One box per kind, named by its kind (as `addPart` names them), and Users always there.
  if (new Set(kinds).size !== kinds.length || parsed.data.parts.some((p) => p.id !== p.kind) || !kinds.includes("users")) return fallback;
  const keep = (kind: LabPartKind) => kind === "users" || (kind === "partner" ? (opts.partner ?? !opts.parts) : !opts.parts || opts.parts.includes(kind));
  const parts = parsed.data.parts.filter((p) => keep(p.kind));
  const restored = !!opts.partner && !parts.some((p) => p.kind === "partner");
  if (restored) parts.push({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
  let d: LabDesign = {
    parts: parts.map(({ shards, limit, breaker, ...p }) => ({
      ...p,
      machines: clampMachines(p.kind, p.machines),
      x: clampX(p.x),
      y: clampY(p.y),
      ...(p.kind === "db" && shards && allowShards ? { shards: clampShards(shards) } : {}),
      ...(p.kind === "gateway" && limit ? { limit: true } : {}),
      ...(p.kind === "app" && breaker && allowBreaker ? { breaker: true } : {}),
    })),
    links: [],
  };
  // Adding the links one by one keeps only the allowed ones between parts still there, and Users' last link.
  for (const l of parsed.data.links) if (!d.links.some((k) => k.from === l.from && k.to === l.to)) d = toggleLink(d, l.from, l.to);
  // A partner put back comes linked from the app servers, as the challenge starts, so the design runs:
  // the link is made sure of, not toggled, since a hand-edited link may have kept it.
  const app = d.parts.find((p) => p.kind === "app");
  if (restored && app && !d.links.some((l) => l.from === app.id && l.to === "partner")) d = toggleLink(d, app.id, "partner");
  return d;
}
