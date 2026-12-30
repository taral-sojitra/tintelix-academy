import { BOX, linkProblem, PARTS, SLOTS, WORLD } from "@tintelix/content/lab";
import { LabDesign as DesignSchema, type LabDesign, type LabPartKind } from "@tintelix/schema";

/** Pure edits to a Design Lab design. Each returns the same design when nothing changes. */

const clampX = (x: number) => Math.round(Math.max(0, Math.min(WORLD.w - BOX.w, x)));
const clampY = (y: number) => Math.round(Math.max(0, Math.min(WORLD.h - BOX.h, y)));
const clampMachines = (kind: LabPartKind, n: number) => (kind === "users" ? 0 : Math.max(1, Math.min(PARTS[kind].maxMachines, Math.round(n))));

export const hasKind = (d: LabDesign, kind: LabPartKind) => d.parts.some((p) => p.kind === kind);

/** Adds a part of `kind` (one per kind, never a second Users) at its slot or where it was dropped. */
export function addPart(d: LabDesign, kind: LabPartKind, at?: { x: number; y: number }): LabDesign {
  if (kind === "users" || hasKind(d, kind)) return d;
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

/** Turns a link off when it's there, on when the rules allow it. Users send to one place only. */
export function toggleLink(d: LabDesign, from: string, to: string): LabDesign {
  if (d.links.some((l) => l.from === from && l.to === to)) return { ...d, links: d.links.filter((l) => !(l.from === from && l.to === to)) };
  if (linkProblem(d, from, to)) return d;
  const fromUsers = d.parts.find((p) => p.id === from)?.kind === "users";
  return { ...d, links: [...d.links.filter((l) => !(fromUsers && l.from === from)), { from, to }] };
}

export function removePart(d: LabDesign, id: string): LabDesign {
  const p = d.parts.find((q) => q.id === id);
  if (!p || p.kind === "users") return d;
  return { parts: d.parts.filter((q) => q.id !== id), links: d.links.filter((l) => l.from !== id && l.to !== id) };
}

const key = (d: LabDesign) =>
  JSON.stringify([
    d.parts.map((p) => `${p.id}:${p.kind}:${p.machines}`).sort(),
    d.links.map((l) => `${l.from}>${l.to}`).sort(),
  ]);

/** The same parts, machines and links, wherever the boxes sit. */
export const sameDesign = (a: LabDesign, b: LabDesign) => key(a) === key(b);

/** A saved design made safe to use: repaired where it can be, otherwise `fallback`. */
export function normalise(raw: unknown, fallback: LabDesign): LabDesign {
  const parsed = DesignSchema.safeParse(raw);
  if (!parsed.success) return fallback;
  const { parts, links } = parsed.data;
  const kinds = parts.map((p) => p.kind);
  if (new Set(kinds).size !== kinds.length || new Set(parts.map((p) => p.id)).size !== parts.length || !kinds.includes("users")) return fallback;
  let d: LabDesign = { parts: parts.map((p) => ({ ...p, machines: clampMachines(p.kind, p.machines), x: clampX(p.x), y: clampY(p.y) })), links: [] };
  // Adding the links one by one keeps only the allowed ones, and Users' last link.
  for (const l of links) if (!d.links.some((k) => k.from === l.from && k.to === l.to)) d = toggleLink(d, l.from, l.to);
  return d;
}
