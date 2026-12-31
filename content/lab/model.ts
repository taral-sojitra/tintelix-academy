import type { LabChallenge, LabDesign, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { PARTS } from "./parts";

/**
 * The Design Lab's load model. Each machine is a queue with workers, as in the Queueing lesson
 * (M/M/c): requests arrive at random, each takes a random amount of work averaging the part's
 * `workMs`, and Erlang's C formula gives the chance of waiting. Requests travel a fixed pipeline,
 * Users → (load balancer) → app servers → (cache) → database, along the design's links.
 */

/** A cache hit, a cache miss, a read with no cache, or a write. */
export type ClassKind = "hit" | "miss" | "read" | "write";

export interface PartLoad {
  id: string;
  kind: LabPartKind;
  /** False when no request reaches it: it costs machines and does nothing. */
  onPath: boolean;
  /** Requests per machine ÷ capacity per machine; 1 or more is overloaded. */
  busy: number;
  /** App machines no request reaches, when there's no load balancer. */
  idle: number;
  /** A database with replicas: the busiest primary's and the busiest replicas' busy. */
  primary?: number;
  replicas?: number;
  /** A database: how many shards it's split into. */
  shards?: number;
}

export interface FlowClass {
  kind: ClassKind;
  /** Requests a second the users send of this kind. */
  perSec: number;
  /** The parts it spends time in, in order. */
  route: string[];
  /** The links it travels, as "from>to", in order. */
  links: string[];
  /** Requests a second that get all the way through. */
  servedPerSec: number;
  /** The first part that turns some of them away. */
  failedAt: string | null;
}

export type LabResult =
  | { ok: false; problem: string }
  | {
      ok: true;
      offered: number;
      served: number;
      /** Milliseconds, or null when something is overloaded and p99 climbs without end. */
      p99: number | null;
      machines: number;
      parts: Record<string, PartLoad>;
      busiest: { id: string; busy: number; which?: "primary" | "replicas" };
      /** Overloaded parts, in pipeline order. */
      overloaded: string[];
      classes: FlowClass[];
    };

export interface GoalCheck {
  id: "served" | "p99" | "machines";
  met: boolean;
}

/** Erlang C: the chance an arriving request waits, for `c` workers and an offered load of `a` busy workers. */
export function erlangC(c: number, a: number): number {
  if (a <= 0) return 0;
  if (a >= c) return 1;
  let term = 1;
  let sum = 0;
  for (let k = 0; k < c; k++) {
    sum += term;
    term *= a / (k + 1);
  }
  const last = (term * c) / (c - a);
  return last / (sum + last);
}

/** Draws one request's time in a machine with `workers` workers, `workMs` average work and `perSec` arrivals. */
function sampler(workers: number, workMs: number, perSec: number): (rand: () => number) => number {
  const mu = 1000 / workMs;
  const wait = erlangC(workers, perSec / mu);
  const drain = workers * mu - perSec;
  return (rand) => {
    let ms = -Math.log(1 - rand()) * workMs;
    if (rand() < wait) ms += (-Math.log(1 - rand()) / drain) * 1000;
    return ms;
  };
}

export function sampleMs(workers: number, workMs: number, perSec: number, rand: () => number): number {
  return sampler(workers, workMs, perSec)(rand);
}

/** mulberry32, so the same design always gets the same p99. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ORDER: LabPartKind[] = ["lb", "app", "cache", "db"];

/**
 * Runs the design under the traffic. `dbDown` takes one machine from the database's first shard
 * (for "works with any one machine down"); the caller makes sure that shard still has one.
 */
export function evaluate(design: LabDesign, traffic: LabTraffic, opts: { samples?: number; seed?: number; dbDown?: boolean } = {}): LabResult {
  const of = (kind: LabPartKind): LabPart | undefined => design.parts.find((p) => p.kind === kind);
  const users = of("users");
  const lb = of("lb");
  const appPart = of("app");
  const cache = of("cache");
  const db = of("db");
  const links = new Set(design.links.map((l) => `${l.from}>${l.to}`));
  const has = (a: LabPart | undefined, b: LabPart | undefined) => !!a && !!b && links.has(`${a.id}>${b.id}`);

  const viaLb = has(users, lb);
  if (!users || (!viaLb && !has(users, appPart))) return { ok: false, problem: "Users need a way in: connect them to a load balancer or an app server." };
  if (viaLb && !has(lb, appPart)) return { ok: false, problem: "The load balancer has nowhere to send requests: connect it to app servers." };
  // Both checks above need a link to the app servers, so they're there from here on.
  const app = appPart!;
  const useCache = has(app, cache);
  const appDb = has(app, db);
  const cacheDb = useCache && has(cache, db);
  if (!appDb && !cacheDb) return { ok: false, problem: "Writes need a database: connect app servers, or the cache, to a database." };

  const entry = viaLb ? { route: [lb!.id, app.id], links: [`${users.id}>${lb!.id}`, `${lb!.id}>${app.id}`] } : { route: [app.id], links: [`${users.id}>${app.id}`] };
  const toDb = (from: LabPart) => `${from.id}>${db!.id}`;
  const classes: FlowClass[] = [];
  const add = (kind: ClassKind, perSec: number, route: string[], via: string[]) => {
    if (perSec > 0) classes.push({ kind, perSec, route: [...entry.route, ...route], links: [...entry.links, ...via], servedPerSec: perSec, failedAt: null });
  };
  if (useCache) {
    add("hit", traffic.reads * traffic.hitRate, [cache!.id], [`${app.id}>${cache!.id}`]);
    add("miss", traffic.reads * (1 - traffic.hitRate), [cache!.id, db!.id], [`${app.id}>${cache!.id}`, cacheDb ? toDb(cache!) : toDb(app)]);
  } else add("read", traffic.reads, [db!.id], [toDb(app)]);
  if (appDb) add("write", traffic.writes, [db!.id], [toDb(app)]);
  else add("write", traffic.writes, [cache!.id, db!.id], [`${app.id}>${cache!.id}`, toDb(cache!)]);

  // Machines each part's load is spread over. A database is split into shards, each with one
  // primary for writes and the rest read replicas; a shard with one machine takes everything.
  const appMachines = viaLb ? app.machines : 1;
  const shards = db ? (db.shards ?? 1) : 1;
  const shardMachines = Array.from({ length: shards }, (_, i) => (db?.machines ?? 1) - (opts.dbDown && i === 0 ? 1 : 0));
  const dbRole = (c: FlowClass, s: number) => (shardMachines[s]! > 1 ? (c.kind === "write" ? "primary" : "replicas") : "all");
  const role = (c: FlowClass, part: LabPart) => (part.kind === "db" ? "db" : "all");
  const machinesFor = (part: LabPart) => (part.kind === "app" ? appMachines : part.machines);
  const roleMachines = (s: number, r: string) => (r === "replicas" ? shardMachines[s]! - 1 : 1);

  const parts: Record<string, PartLoad> = {};
  const perMachine = new Map<string, number>();
  for (const p of design.parts) if (p.kind !== "users") parts[p.id] = { id: p.id, kind: p.kind, onPath: false, busy: 0, idle: p.kind === "app" ? app.machines - appMachines : 0 };
  for (const kind of ORDER) {
    const part = of(kind);
    if (!part) continue;
    const through = classes.filter((c) => c.route.includes(part.id));
    if (!through.length) continue;
    const load = parts[part.id]!;
    load.onPath = true;
    if (kind !== "db") {
      const lambda = through.reduce((s, c) => s + c.servedPerSec, 0) / machinesFor(part);
      const busy = lambda / PARTS[kind].capacity;
      perMachine.set(`${part.id}:all`, lambda);
      load.busy = busy;
      if (busy >= 1)
        for (const c of through) {
          c.servedPerSec /= busy;
          c.failedAt ??= part.id;
        }
      continue;
    }
    // Each class spreads evenly over the shards; within a shard, by role.
    load.shards = shards;
    const keep = new Map<FlowClass, number>(through.map((c) => [c, 0]));
    for (let s = 0; s < shards; s++)
      for (const r of ["all", "primary", "replicas"]) {
        const group = through.filter((c) => dbRole(c, s) === r);
        if (!group.length) continue;
        const lambda = group.reduce((sum, c) => sum + c.servedPerSec / shards, 0) / roleMachines(s, r);
        const busy = lambda / PARTS.db.capacity;
        perMachine.set(`${part.id}:${s}:${r}`, lambda);
        load.busy = Math.max(load.busy, busy);
        if ((db?.machines ?? 1) > 1) {
          if (r === "replicas") load.replicas = Math.max(load.replicas ?? 0, busy);
          else load.primary = Math.max(load.primary ?? 0, busy);
        }
        for (const c of group) keep.set(c, keep.get(c)! + (busy >= 1 ? 1 / busy : 1) / shards);
      }
    if ((db?.machines ?? 1) > 1) {
      load.primary ??= 0;
      load.replicas ??= 0;
    }
    for (const [c, k] of keep)
      if (k < 1 - 1e-12) {
        c.servedPerSec *= k;
        c.failedAt ??= part.id;
      }
  }

  const machines = design.parts.reduce((s, p) => s + (p.kind === "users" ? 0 : p.machines * (p.kind === "db" ? (p.shards ?? 1) : 1)), 0);
  const offered = traffic.reads + traffic.writes;
  const served = classes.reduce((s, c) => s + c.servedPerSec, 0);
  const onPath = ORDER.map(of).filter((p): p is LabPart => !!p && parts[p.id]!.onPath);
  const overloaded = onPath.filter((p) => parts[p.id]!.busy >= 1).map((p) => p.id);
  let busiest: { id: string; busy: number; which?: "primary" | "replicas" } = { id: app.id, busy: parts[app.id]!.busy };
  for (const p of onPath) {
    const l = parts[p.id]!;
    if (l.busy > busiest.busy) busiest = l.primary !== undefined ? { id: p.id, busy: l.busy, which: l.primary >= l.replicas! ? "primary" : "replicas" } : { id: p.id, busy: l.busy };
  }

  let p99: number | null = null;
  if (!overloaded.length) {
    const draw = new Map<string, (rand: () => number) => number>();
    const time = (c: FlowClass, id: string, rand: () => number) => {
      const part = design.parts.find((p) => p.id === id)!;
      // A database visit lands on one shard; a single shard draws no number, so PR 1's p99s stay put.
      const s = part.kind === "db" && shards > 1 ? Math.min(shards - 1, Math.floor(rand() * shards)) : 0;
      const key = part.kind === "db" ? `${id}:${s}:${dbRole(c, s)}` : `${id}:${role(c, part)}`;
      let f = draw.get(key);
      if (!f) draw.set(key, (f = sampler(PARTS[part.kind].workers, PARTS[part.kind].workMs, perMachine.get(key) ?? 0)));
      return f(rand);
    };
    const rand = seeded(opts.seed ?? 7);
    const n = opts.samples ?? 20000;
    const xs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let u = rand() * offered;
      const c = classes.find((k) => (u -= k.perSec) < 0) ?? classes[classes.length - 1]!;
      let ms = 0;
      for (const id of c.route) ms += time(c, id, rand);
      xs[i] = ms;
    }
    xs.sort();
    p99 = Math.round(xs[Math.floor(0.99 * n)]!);
  }
  return { ok: true, offered, served, p99, machines, parts, busiest, overloaded, classes };
}

/** Which goals a run meets; none when the design can't run. */
export function checkGoals(result: LabResult, goals: LabChallenge["goals"]): GoalCheck[] {
  if (!result.ok) return [];
  return [
    { id: "served", met: result.served >= result.offered - 1e-9 },
    { id: "p99", met: result.p99 !== null && result.p99 < goals.p99Ms },
    { id: "machines", met: result.machines <= goals.machines },
  ];
}
