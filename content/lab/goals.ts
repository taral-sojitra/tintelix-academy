import type { LabChallenge, LabDesign, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { evaluate, type LabResult } from "./model";
import { PARTS } from "./parts";

export type GoalId = "served" | "p99" | "jobs" | "oneDown" | "fresh" | "machines";

export interface GoalCheck {
  id: GoalId;
  met: boolean;
  /** Why a "jobs", "one machine down" or "fresh reads" goal isn't met. */
  detail?: string;
}

/** What one machine of each kind is called in "With one … down". */
const MACHINE: Record<Exclude<LabPartKind, "users" | "partner">, string> = {
  lb: "load balancer",
  app: "app server",
  cache: "cache machine",
  db: "database machine",
  gateway: "API gateway",
  queue: "message queue machine",
  workers: "worker machine",
};

/** Busy as a percentage, with a thousands comma as on the boxes ("1,250%"). */
const pct = (busy: number) => `${Math.round(busy * 100).toLocaleString("en-US")}%`;

/** "App server", or "Database (primary)" when a database's primary or replicas are meant. */
function nameOf(design: LabDesign, result: Extract<LabResult, { ok: true }>, id: string): string {
  const part = design.parts.find((p) => p.id === id)!;
  const load = result.parts[id]!;
  if (load.primary === undefined) return PARTS[part.kind].name;
  return `${PARTS[part.kind].name} (${load.primary >= (load.replicas ?? 0) ? "primary" : "read replicas"})`;
}

const withPart = (d: LabDesign, id: string, change: Partial<LabPart>): LabDesign => ({ ...d, parts: d.parts.map((p) => (p.id === id ? { ...p, ...change } : p)) });
const withoutPart = (d: LabDesign, id: string): LabDesign => ({ parts: d.parts.filter((p) => p.id !== id), links: d.links.filter((l) => l.from !== id && l.to !== id) });

/**
 * "Works with any one machine down": the design runs again once for each part on the request path,
 * with one of its machines down, and each run must still serve everything with p99 under the limit.
 * An API gateway counts as the front door, like a load balancer. The message queue, workers and the
 * payment partner aren't checked: no challenge asks for this goal with them.
 */
export function oneMachineDown(design: LabDesign, traffic: LabTraffic, result: LabResult, p99Ms: number): { met: boolean; detail?: string } {
  if (!result.ok) return { met: false };
  // A design that fails with every machine up would be blamed on whichever part is taken away first.
  if (result.served < result.offered - 1e-9 || result.p99 === null || result.p99 >= p99Ms) return { met: false, detail: "It doesn't hold with every machine up yet, so it can't with one down." };
  const on = (kind: LabPartKind) => design.parts.find((p) => p.kind === kind && result.parts[p.id]?.onPath);
  const fail = (detail: string) => ({ met: false, detail });
  for (const kind of ["lb", "gateway", "app", "cache", "db"] as const) {
    const part = on(kind);
    if (!part) continue;
    const only = part.machines === 1;
    const prefix = `With ${only ? "the only" : "one"} ${MACHINE[kind]} down`;
    let run: LabResult;
    if (kind === "lb" || kind === "gateway") {
      if (only) return fail(`${prefix}: users can't get in.`);
      run = evaluate(withPart(design, part.id, { machines: part.machines - 1 }), traffic);
    } else if (kind === "app") {
      if (!on("lb") && !on("gateway")) return fail("With an app server down: nothing moves users off it without a load balancer.");
      if (only) return fail(`${prefix}: no app server is left.`);
      run = evaluate(withPart(design, part.id, { machines: part.machines - 1 }), traffic);
    } else if (kind === "cache") {
      // A cache machine takes its share of cached items with it; those reads fall through to the database.
      run = only ? evaluate(withoutPart(design, part.id), traffic) : evaluate(withPart(design, part.id, { machines: part.machines - 1 }), { ...traffic, hitRate: (traffic.hitRate * (part.machines - 1)) / part.machines });
      if (!run.ok) return fail(`${prefix}: requests have no way to the database.`);
    } else {
      if (only) return fail(`With one ${MACHINE.db} down: part of the data has no machine left.`);
      run = evaluate(design, traffic, { dbDown: true });
    }
    if (!run.ok) return fail(`${prefix}: ${run.problem}`);
    if (run.overloaded.length) return fail(`${prefix}: ${nameOf(design, run, run.overloaded[0]!)} ${pct(run.parts[run.overloaded[0]!]!.busy)} busy.`);
    if (run.p99 === null || run.p99 >= p99Ms) return fail(`${prefix}: p99 ${run.p99} ms.`);
  }
  return { met: true };
}

/** "Every read is fresh": no read is answered by a cache or a read replica, which can be a moment behind. */
export function freshReads(design: LabDesign, result: LabResult): { met: boolean; detail?: string } {
  if (!result.ok) return { met: false };
  if (result.classes.some((c) => c.kind === "hit" || c.kind === "miss")) return { met: false, detail: "Some reads come from a cache, which can be a moment behind" };
  const db = design.parts.find((p) => p.kind === "db");
  if (db && db.machines > 1 && result.classes.some((c) => c.kind === "read" && c.perSec > 0)) return { met: false, detail: "Some reads come from read replicas, which can be a moment behind" };
  return { met: true };
}

/** Which goals a run meets, in the order the page lists them; none when the design can't run. */
export function checkGoals(design: LabDesign, traffic: LabTraffic, result: LabResult, goals: LabChallenge["goals"]): GoalCheck[] {
  if (!result.ok) return [];
  const out: GoalCheck[] = [
    { id: "served", met: result.served >= result.offered - 1e-9 },
    { id: "p99", met: result.p99 !== null && result.p99 < goals.p99Ms },
  ];
  if (result.jobs) {
    const { done, workersBusy } = result.jobs;
    out.push(done || workersBusy === null || workersBusy < 1 ? { id: "jobs", met: done } : { id: "jobs", met: false, detail: `Workers fall behind: ${pct(workersBusy)} busy, so the queue grows without end` });
  }
  if (goals.oneDown) out.push({ id: "oneDown", ...oneMachineDown(design, traffic, result, goals.p99Ms) });
  if (goals.freshReads) out.push({ id: "fresh", ...freshReads(design, result) });
  out.push({ id: "machines", met: result.machines <= goals.machines });
  return out;
}
