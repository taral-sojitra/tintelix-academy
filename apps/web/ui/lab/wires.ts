import { BOX, PARTS, type PartLoad } from "@tintelix/content/lab";
import type { LabDesign, LabLink, LabPart, LabPartKind } from "@tintelix/schema";
import { makeWire, type Point, type Wire } from "@tintelix/stage/geometry";
import type { IconName } from "@tintelix/stage/icons";

/** The icon on each kind of part's tile, as in the lessons. */
export const KIND_ICON: Record<LabPartKind, IconName> = { users: "users", lb: "lb", app: "server", cache: "bolt", db: "db", gateway: "shuffle", queue: "list", workers: "wrench", partner: "edge" };

export const num = (n: number) => Math.round(n).toLocaleString("en-US");

/** "About 1,600 requests a second per machine" for a part with a capacity. */
export const capacityLine = (kind: LabPartKind) => `About ${num(PARTS[kind].capacity)} requests a second per machine`;

/** All of a part's machines: a database's are its machines per shard times its shards. */
export const totalMachines = (p: LabPart) => p.machines * (p.kind === "db" ? (p.shards ?? 1) : 1);

export const linkId = (l: LabLink) => `${l.from}>${l.to}`;

/** A wire leaves the right edge of one box and enters the left edge of the next, at mid-height. */
export function wireOf(design: LabDesign, l: LabLink): Wire | null {
  const a = design.parts.find((p) => p.id === l.from);
  const b = design.parts.find((p) => p.id === l.to);
  if (!a || !b) return null;
  return makeWire(outPoint(a), [b.x, b.y + BOX.h / 2], 32);
}

export const outPoint = (p: LabPart): Point => [p.x + BOX.w, p.y + BOX.h / 2];

export const pathOf = (pts: Point[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

export type BusyLevel = "ok" | "warn" | "high" | "over";
export const busyLevel = (busy: number): BusyLevel => (busy >= 1 ? "over" : busy >= 0.9 ? "high" : busy >= 0.7 ? "warn" : "ok");

/** Busy as a percentage; never 100% for a part that isn't overloaded. */
export const busyPct = (x: number) => `${x < 1 ? Math.min(99, Math.round(x * 100)) : Math.round(x * 100)}%`;
const pct = busyPct;

/** What a box says about its load after a run. */
export function busyText(l: PartLoad): string {
  if (!l.onPath) return "Not on the path: it costs machines and does nothing";
  const core = l.primary !== undefined ? `primary ${pct(l.primary)} · replicas ${pct(l.replicas ?? 0)} busy` : `${pct(l.busy)} busy`;
  const text = l.busy >= 1 ? `Overloaded: ${core}` : core[0]!.toUpperCase() + core.slice(1);
  return l.idle > 0 ? `${text} · ${l.idle} idle` : text;
}
