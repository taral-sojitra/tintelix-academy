import type { LabDesign, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { PARTS, RATE_LIMIT } from "./parts";

/**
 * The Design Lab's load model. Each machine is a queue with workers, as in the Queueing lesson
 * (M/M/c): requests arrive at random, each takes a random amount of work averaging the part's
 * `workMs`, and Erlang's C formula gives the chance of waiting. Requests travel a fixed pipeline,
 * Users → (load balancer or API gateway) → app servers → (cache, message queue) → database, along
 * the design's links. Workers take jobs off the queue on their own time.
 *
 * App servers can spend different times on different requests (a write that sends an email, or
 * waits for the payment partner). Busy counts the real time spent; for waiting, a machine is one
 * queue whose work is the mix's average, and each request's own work is drawn around its own
 * average. That's an approximation, and "How the numbers work" says so.
 */

/**
 * A cache hit, a cache miss, a read with no cache, or a write; the flooding client's reads that get
 * past the front door, and those an API gateway turns away; a job for the workers; and a checkout's
 * call to the payment partner (drawn, never loaded: its time is the app server's).
 */
export type ClassKind = "hit" | "miss" | "read" | "write" | "flood" | "refused" | "job" | "call";

export interface PartLoad {
  id: string;
  kind: LabPartKind;
  /** False when no request reaches it: it costs machines and does nothing. */
  onPath: boolean;
  /** Work arriving per machine ÷ what a machine can do; 1 or more is overloaded. */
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
  /** A normal request: counted in served and in p99. The flood and jobs aren't. */
  normal: boolean;
  /** Work in ms at a part, where it isn't the part's own: an app server sending an email, or waiting on the partner. */
  work?: Record<string, number>;
}

export type LabResult =
  | { ok: false; problem: string }
  | {
      ok: true;
      /** Normal requests a second, and how many get through. */
      offered: number;
      served: number;
      /** Milliseconds, or null when something on the request path is overloaded and p99 climbs without end. */
      p99: number | null;
      machines: number;
      parts: Record<string, PartLoad>;
      busiest: { id: string; busy: number; which?: "primary" | "replicas" };
      /** Overloaded parts, in pipeline order. */
      overloaded: string[];
      classes: FlowClass[];
      /** Requests a second answered with the fallback because the circuit breaker is on. */
      fallback: number;
      /** What happened to the flooding client's requests, when there is one. */
      flood: { offered: number; passed: number; refused: number } | null;
      /** The slow jobs writes start, when there are any: done unless the workers fall behind (or, done inline, unless requests fail). */
      jobs: { perSec: number; noun: string; done: boolean; workersBusy: number | null } | null;
    };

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

/**
 * Draws one request's time in a machine with `workers` workers, `meanMs` average work over all its
 * requests and `perSec` arrivals: its own work (averaging `ownMs`), plus a wait if it has to queue.
 */
function sampler(workers: number, meanMs: number, perSec: number): (rand: () => number, ownMs: number) => number {
  const mu = 1000 / meanMs;
  const wait = erlangC(workers, perSec / mu);
  const drain = workers * mu - perSec;
  return (rand, ownMs) => {
    let ms = -Math.log(1 - rand()) * ownMs;
    if (rand() < wait) ms += (-Math.log(1 - rand()) / drain) * 1000;
    return ms;
  };
}

export function sampleMs(workers: number, workMs: number, perSec: number, rand: () => number): number {
  return sampler(workers, workMs, perSec)(rand, workMs);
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

const ORDER: LabPartKind[] = ["lb", "gateway", "app", "cache", "queue", "db", "workers"];

/**
 * Runs the design under the traffic. `dbDown` takes one machine from the database's first shard
 * (for "works with any one machine down"); the caller makes sure that shard still has one.
 */
export function evaluate(design: LabDesign, traffic: LabTraffic, opts: { samples?: number; seed?: number; dbDown?: boolean } = {}): LabResult {
  const of = (kind: LabPartKind): LabPart | undefined => design.parts.find((p) => p.kind === kind);
  const users = of("users");
  const lb = of("lb");
  const gateway = of("gateway");
  const appPart = of("app");
  const cache = of("cache");
  const db = of("db");
  const queue = of("queue");
  const workers = of("workers");
  const partner = of("partner");
  const links = new Set(design.links.map((l) => `${l.from}>${l.to}`));
  const has = (a: LabPart | undefined, b: LabPart | undefined) => !!a && !!b && links.has(`${a.id}>${b.id}`);

  // The front door: a load balancer or an API gateway that Users send to, if any.
  const front = has(users, lb) ? lb : has(users, gateway) ? gateway : undefined;
  if (!users || (!front && !has(users, appPart)))
    return { ok: false, problem: gateway ? "Users need a way in: connect them to a load balancer, an API gateway or an app server." : "Users need a way in: connect them to a load balancer or an app server." };
  if (front && !has(front, appPart)) return { ok: false, problem: `The ${front.kind === "lb" ? "load balancer" : "API gateway"} has nowhere to send requests: connect it to app servers.` };
  // Both checks above need a link to the app servers, so they're there from here on.
  const app = appPart!;
  const useCache = has(app, cache);
  const appDb = has(app, db);
  const cacheDb = useCache && has(cache, db);
  if (!appDb && !cacheDb) return { ok: false, problem: "Writes need a database: connect app servers, or the cache, to a database." };
  const toQueue = has(app, queue);
  if (toQueue && !has(queue, workers)) return { ok: false, problem: "The message queue has no workers: connect it to workers." };
  if (traffic.partner && !has(app, partner)) return { ok: false, problem: "Checkouts need the payment partner: connect app servers to it." };

  const queued = toQueue && !!traffic.job;
  const breaker = !!traffic.partner && !!app.breaker;
  const entry = front ? { route: [front.id, app.id], links: [`${users.id}>${front.id}`, `${front.id}>${app.id}`] } : { route: [app.id], links: [`${users.id}>${app.id}`] };
  const toDb = (from: LabPart) => `${from.id}>${db!.id}`;
  const classes: FlowClass[] = [];
  const add = (kind: ClassKind, perSec: number, route: string[], via: string[], more: { normal?: boolean; work?: Record<string, number>; dots?: string[] } = {}) => {
    if (perSec > 0)
      classes.push({ kind, perSec, route: [...entry.route, ...route], links: more.dots ?? [...entry.links, ...via], servedPerSec: perSec, failedAt: null, normal: more.normal ?? true, ...(more.work ? { work: more.work } : {}) });
  };
  const reads = (kind: ClassKind | null, perSec: number) => {
    if (useCache) {
      add(kind ?? "hit", perSec * traffic.hitRate, [cache!.id], [`${app.id}>${cache!.id}`], { normal: !kind });
      add(kind ?? "miss", perSec * (1 - traffic.hitRate), [cache!.id, db!.id], [`${app.id}>${cache!.id}`, cacheDb ? toDb(cache!) : toDb(app)], { normal: !kind });
    } else add(kind ?? "read", perSec, [db!.id], [toDb(app)], { normal: !kind });
  };
  reads(null, traffic.reads);
  // A write's own work at an app server: plus the job when it's done inline, plus the partner's time unless the breaker cuts it short.
  const writeMs = PARTS.app.workMs + (traffic.job && !queued ? traffic.job.ms : 0) + (traffic.partner && !breaker ? traffic.partner.slowMs : 0);
  const write = {
    work: writeMs === PARTS.app.workMs ? undefined : { [app.id]: writeMs },
    pre: queued ? [queue!.id] : [],
  };
  if (appDb) add("write", traffic.writes, [...write.pre, db!.id], [toDb(app)], write);
  else add("write", traffic.writes, [...write.pre, cache!.id, db!.id], [`${app.id}>${cache!.id}`, toDb(cache!)], write);

  // The flooding client: an API gateway with its limit on lets 100 a second through and turns the rest away.
  const floodIn = traffic.flood ?? 0;
  const passed = front?.kind === "gateway" && front.limit ? Math.min(floodIn, RATE_LIMIT) : floodIn;
  reads("flood", passed);
  if (floodIn - passed > 0) classes.push({ kind: "refused", perSec: floodIn - passed, route: [front!.id], links: [`${users.id}>${front!.id}`], servedPerSec: floodIn - passed, failedAt: null, normal: false });
  const writeClass = classes.find((c) => c.kind === "write");
  // Checkouts that wait on the partner call it: drawn from the app servers to the partner, with no route, so no load.
  const callClass: FlowClass | null =
    traffic.partner && !breaker && writeClass ? { kind: "call", perSec: traffic.writes, route: [], links: [`${app.id}>${partner!.id}`], servedPerSec: traffic.writes, failedAt: null, normal: false } : null;
  if (callClass) classes.push(callClass);
  const jobClass: FlowClass | null = queued
    ? { kind: "job", perSec: traffic.writes, route: [workers!.id], links: [`${app.id}>${queue!.id}`, `${queue!.id}>${workers!.id}`], servedPerSec: traffic.writes, failedAt: null, normal: false }
    : null;
  if (jobClass && jobClass.perSec > 0) classes.push(jobClass);

  // Machines each part's load is spread over. A database is split into shards, each with one
  // primary for writes and the rest read replicas; a shard with one machine takes everything.
  const appMachines = front ? app.machines : 1;
  const shards = db ? (db.shards ?? 1) : 1;
  const shardMachines = Array.from({ length: shards }, (_, i) => (db?.machines ?? 1) - (opts.dbDown && i === 0 ? 1 : 0));
  const dbRole = (c: FlowClass, s: number) => (shardMachines[s]! > 1 ? (c.kind === "write" ? "primary" : "replicas") : "all");
  const role = (c: FlowClass, part: LabPart) => (part.kind === "db" ? "db" : "all");
  const machinesFor = (part: LabPart) => (part.kind === "app" ? appMachines : part.machines);
  const roleMachines = (s: number, r: string) => (r === "replicas" ? shardMachines[s]! - 1 : 1);
  // A part's own average work; workers spend the challenge's job time on each job.
  const baseMs = (kind: LabPartKind) => (kind === "workers" ? (traffic.job?.ms ?? PARTS.workers.workMs) : PARTS[kind].workMs);
  const capacityOf = (kind: LabPartKind) => (kind === "workers" ? (PARTS.workers.workers * 1000) / baseMs(kind) : PARTS[kind].capacity);
  const workAt = (c: FlowClass, part: LabPart) => c.work?.[part.id] ?? baseMs(part.kind);

  const parts: Record<string, PartLoad> = {};
  const perMachine = new Map<string, number>();
  // Average work per request at a machine whose requests don't all take the same time.
  const meanMs = new Map<string, number>();
  for (const p of design.parts) if (p.kind !== "users") parts[p.id] = { id: p.id, kind: p.kind, onPath: false, busy: 0, idle: p.kind === "app" ? app.machines - appMachines : 0 };
  if (partner && parts[partner.id]) parts[partner.id]!.onPath = !!traffic.partner && !breaker && traffic.writes > 0;
  for (const kind of ORDER) {
    const part = of(kind);
    if (!part) continue;
    // Jobs exist only for the orders that were taken.
    if (kind === "workers" && jobClass) jobClass.perSec = jobClass.servedPerSec = writeClass?.servedPerSec ?? 0;
    const through = classes.filter((c) => c.route.includes(part.id) && c.perSec > 0);
    if (!through.length) continue;
    const load = parts[part.id]!;
    load.onPath = true;
    if (kind !== "db") {
      const base = baseMs(kind);
      const m = machinesFor(part);
      let lambda = 0;
      let equiv = 0;
      let mixed = false;
      for (const c of through) {
        const w = workAt(c, part);
        lambda += c.servedPerSec;
        // Requests that take longer count as several of the part's usual ones.
        equiv += c.servedPerSec * (w === base ? 1 : w / base);
        mixed ||= w !== base;
      }
      lambda /= m;
      const busy = equiv / m / capacityOf(kind);
      perMachine.set(`${part.id}:all`, lambda);
      if (mixed) meanMs.set(`${part.id}:all`, (equiv / m / lambda) * base);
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
  // Only the checkouts that were taken call the partner.
  if (callClass) callClass.perSec = callClass.servedPerSec = writeClass!.servedPerSec;
  // The gateway turned these away on purpose.
  for (const c of classes)
    if (c.kind === "refused") {
      c.servedPerSec = 0;
      c.failedAt = front!.id;
    }

  const normal = classes.filter((c) => c.normal);
  const machines = design.parts.reduce((s, p) => s + (p.kind === "users" ? 0 : p.machines * (p.kind === "db" ? (p.shards ?? 1) : 1)), 0);
  const offered = traffic.reads + traffic.writes;
  const served = normal.reduce((s, c) => s + c.servedPerSec, 0);
  const onPath = ORDER.map(of).filter((p): p is LabPart => !!p && parts[p.id]!.onPath);
  const overloaded = onPath.filter((p) => parts[p.id]!.busy >= 1).map((p) => p.id);
  let busiest: { id: string; busy: number; which?: "primary" | "replicas" } = { id: app.id, busy: parts[app.id]!.busy };
  for (const p of onPath) {
    const l = parts[p.id]!;
    if (l.busy > busiest.busy) busiest = l.primary !== undefined ? { id: p.id, busy: l.busy, which: l.primary >= l.replicas! ? "primary" : "replicas" } : { id: p.id, busy: l.busy };
  }

  let p99: number | null = null;
  // Workers falling behind don't slow requests down: nobody waits for a job.
  if (!overloaded.some((id) => normal.some((c) => c.route.includes(id)))) {
    const draw = new Map<string, (rand: () => number, ownMs: number) => number>();
    const time = (c: FlowClass, id: string, rand: () => number) => {
      const part = design.parts.find((p) => p.id === id)!;
      // A database visit lands on one shard; a single shard draws no number, so PR 1's p99s stay put.
      const s = part.kind === "db" && shards > 1 ? Math.min(shards - 1, Math.floor(rand() * shards)) : 0;
      const key = part.kind === "db" ? `${id}:${s}:${dbRole(c, s)}` : `${id}:${role(c, part)}`;
      let f = draw.get(key);
      if (!f) draw.set(key, (f = sampler(PARTS[part.kind].workers, meanMs.get(key) ?? baseMs(part.kind), perMachine.get(key) ?? 0)));
      return f(rand, workAt(c, part));
    };
    const rand = seeded(opts.seed ?? 7);
    const n = opts.samples ?? 20000;
    const xs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let u = rand() * offered;
      const c = normal.find((k) => (u -= k.perSec) < 0) ?? normal[normal.length - 1]!;
      let ms = 0;
      for (const id of c.route) ms += time(c, id, rand);
      xs[i] = ms;
    }
    xs.sort();
    p99 = Math.round(xs[Math.floor(0.99 * n)]!);
  }

  const fallback = breaker ? (writeClass?.servedPerSec ?? 0) : 0;
  // What got past the front door: an overloaded gateway or balancer turns some of the flood away too.
  const frontBusy = front ? parts[front.id]!.busy : 0;
  const got = frontBusy >= 1 ? passed / frontBusy : passed;
  const flood = traffic.flood ? { offered: floodIn, passed: got, refused: floodIn - got } : null;
  let jobs: Extract<LabResult, { ok: true }>["jobs"] = null;
  // No writes, no orders, so no emails.
  if (traffic.job && traffic.writes > 0) {
    const workersBusy = queued ? parts[workers!.id]!.busy : null;
    // Every job is done only if every order is taken and, with a queue, the workers keep up.
    jobs = { perSec: traffic.writes, noun: traffic.job.noun, done: served >= offered - 1e-9 && (workersBusy === null || workersBusy < 1), workersBusy };
  }
  return { ok: true, offered, served, p99, machines, parts, busiest, overloaded, classes, fallback, flood, jobs };
}
