import { BOX, PARTS, type PartLoad } from "@tintelix/content/lab";
import type { LabDesign, LabLink, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { makeWire, type Point, type Wire } from "@tintelix/stage/geometry";
import type { IconName } from "@tintelix/stage/icons";

/** The icon on each kind of part's tile, as in the lessons. */
export const KIND_ICON: Record<LabPartKind, IconName> = { users: "users", lb: "lb", app: "server", cache: "bolt", db: "db", gateway: "shuffle", queue: "list", workers: "wrench", partner: "edge" };

export const num = (n: number) => Math.round(n).toLocaleString("en-US");

/** What a part works on: workers do the challenge's jobs ("emails"), a queue holds messages, the rest take requests. */
export const unitOf = (kind: LabPartKind, traffic?: LabTraffic) => (kind === "workers" ? `${traffic?.job?.noun ?? "job"}s` : kind === "queue" ? "messages" : "requests");

/** A part's average work per request in ms; workers spend the challenge's job time. */
export const workMsOf = (kind: LabPartKind, traffic?: LabTraffic) => (kind === "workers" ? (traffic?.job?.ms ?? PARTS.workers.workMs) : PARTS[kind].workMs);

/** What one machine can take a second. */
export const capacityOf = (kind: LabPartKind, traffic?: LabTraffic) => (kind === "workers" ? (PARTS.workers.workers * 1000) / workMsOf(kind, traffic) : PARTS[kind].capacity);

/** "About 1,600 requests a second per machine" for a part with a capacity. */
export const capacityLine = (kind: LabPartKind, traffic?: LabTraffic) => `About ${num(capacityOf(kind, traffic))} ${unitOf(kind, traffic)} a second per machine`;

/** Users and the payment partner aren't machines of the design. */
export const hasMachines = (kind: LabPartKind) => kind !== "users" && kind !== "partner";

/** The lines under a box's name, besides Users' traffic: a database's shards, a switch that's on, the partner's time. */
export function boxSubs(p: LabPart, traffic?: LabTraffic): string[] {
  const out: string[] = [];
  if (p.kind === "db" && (p.shards ?? 1) > 1) out.push(`${p.shards} shards`);
  if (p.kind === "gateway" && p.limit) out.push("Limit on");
  if (p.kind === "app" && p.breaker) out.push("Breaker on");
  if (p.kind === "partner" && traffic?.partner) out.push(`Takes ${num(traffic.partner.slowMs)} ms today`);
  return out;
}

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
export const busyPct = (x: number) => `${x < 1 ? Math.min(99, Math.round(x * 100)) : num(x * 100)}%`;
const pct = busyPct;

/** What a box says about its load after a run. */
export function busyText(l: PartLoad): string {
  // The partner isn't yours: it has no busy figure, only whether checkouts call it.
  if (l.kind === "partner") return l.onPath ? "Called by every checkout" : "Breaker on: not called";
  if (!l.onPath) return "Not on the path: it costs machines and does nothing";
  const core = l.primary !== undefined ? `primary ${pct(l.primary)} · replicas ${pct(l.replicas ?? 0)} busy` : `${pct(l.busy)} busy`;
  const text = l.busy >= 1 ? `Overloaded: ${core}` : core[0]!.toUpperCase() + core.slice(1);
  return l.idle > 0 ? `${text} · ${l.idle} idle` : text;
}
