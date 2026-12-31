import type { LabDesign, LabPartKind } from "@tintelix/schema";
import appServer from "../components/app-server.json";
import cache from "../components/cache.json";
import database from "../components/database.json";
import loadBalancer from "../components/load-balancer.json";
import messageBroker from "../components/message-broker.json";
import users from "../components/users.json";

export interface PartInfo {
  /** The part's name, as on its button. */
  name: string;
  /** How a group of its machines is named: "app servers". */
  plural: string;
  /** With an article, for sentences: "a cache", "app servers". */
  noun: string;
  /** Where "About this part" goes: its Components card, or the lesson that teaches it. */
  about: string;
  oneLine: string;
  /** Requests one machine works on at once (cores, connections). */
  workers: number;
  /** Average work per request, in ms. */
  workMs: number;
  /** Requests a second one machine can take: workers × 1000 ÷ workMs. */
  capacity: number;
  maxMachines: number;
  sendsTo: LabPartKind[];
  /** Where the numbers come from, for "How the numbers work". */
  source: string;
}

const part = (p: Omit<PartInfo, "capacity">): PartInfo => ({ ...p, capacity: p.workers ? Math.round((p.workers * 1000) / p.workMs) : 0 });

/** Every part a design can use, with the spec's numbers. */
export const PARTS: Record<LabPartKind, PartInfo> = {
  users: part({ name: "Users", plural: "users", noun: "users", about: "/components#users", oneLine: users.oneLine, workers: 0, workMs: 0, maxMachines: 0, sendsTo: ["lb", "gateway", "app"], source: "The challenge's traffic." }),
  lb: part({ name: "Load balancer", plural: "load balancers", noun: "a load balancer", about: "/components#load-balancer", oneLine: loadBalancer.oneLine, workers: 16, workMs: 0.32, maxMachines: 4, sendsTo: ["app"], source: "Components: under 1 ms added. The 50,000 a second and 16 at once are assumed for the Lab." }),
  app: part({ name: "App server", plural: "app servers", noun: "app servers", about: "/components#app-server", oneLine: appServer.oneLine, workers: 8, workMs: 5, maxMachines: 20, sendsTo: ["cache", "db", "queue", "partner"], source: "Scaling lesson: 200 requests a second per core, on 8-core machines." }),
  cache: part({ name: "Cache", plural: "cache machines", noun: "a cache", about: "/components#cache", oneLine: cache.oneLine, workers: 50, workMs: 0.5, maxMachines: 8, sendsTo: ["db"], source: "Components: about 0.5 ms to read from memory. The 100,000 a second and 50 at once are assumed for the Lab." }),
  db: part({ name: "Database", plural: "database machines", noun: "a database", about: "/components#database", oneLine: database.oneLine, workers: 10, workMs: 2, maxMachines: 6, sendsTo: [], source: "Replication lesson: 5,000 a second per machine. Components: a simple indexed read takes 1–10 ms. The 10 at once is assumed for the Lab." }),
  gateway: part({ name: "API gateway", plural: "API gateways", noun: "an API gateway", about: "/system-design/api-gateway", oneLine: "One front door for an API: it checks who is calling, sends each request on, and can turn away a client that sends too much.", workers: 16, workMs: 0.8, maxMachines: 4, sendsTo: ["app"], source: "API gateway lesson: one front door for sign-in checks, routing and rate limits. The 20,000 a second and 16 at once are assumed for the Lab." }),
  queue: part({ name: "Message queue", plural: "message queue machines", noun: "a message queue", about: "/components#message-broker", oneLine: messageBroker.oneLine, workers: 50, workMs: 1, maxMachines: 4, sendsTo: ["workers"], source: "Components: a message broker holds messages so the sender doesn't wait. The 50,000 a second and 50 at once are assumed for the Lab." }),
  workers: part({ name: "Workers", plural: "worker machines", noun: "workers", about: "/system-design/message-queues", oneLine: "Machines that take jobs off a queue and do them at their own pace, so no request waits for the job.", workers: 8, workMs: 40, maxMachines: 20, sendsTo: [], source: "Message queues lesson: workers drain the queue at their own pace. 8 at once, like an app server; the time per job is the challenge's." }),
  partner: part({ name: "Payment partner", plural: "payment partner", noun: "the payment partner", about: "/system-design/retries-and-circuit-breakers", oneLine: "Another company's service that your app servers call. You can't add machines to it or make it faster.", workers: 0, workMs: 0, maxMachines: 0, sendsTo: [], source: "The challenge's partner." }),
};

/** The parts a challenge offers when it doesn't list its own. */
export const DEFAULT_PARTS: LabPartKind[] = ["lb", "app", "cache", "db"];

/** Requests a second an API gateway lets one client through with its limit on. */
export const RATE_LIMIT = 100;

/** The canvas, in world units, and the size of a box on it. */
export const WORLD = { w: 1120, h: 420 };
export const BOX = { w: 190, h: 84 };

/** Where each kind of part goes when it's added with a button. */
export const SLOTS: Record<LabPartKind, { x: number; y: number }> = {
  users: { x: 24, y: 174 },
  // Below the Users → App server wire, so a balancer that isn't connected yet doesn't look connected.
  lb: { x: 230, y: 300 },
  app: { x: 436, y: 174 },
  cache: { x: 680, y: 70 },
  db: { x: 680, y: 278 },
  // Above the Users → App server wire, opposite the balancer.
  gateway: { x: 230, y: 40 },
  queue: { x: 680, y: 174 },
  workers: { x: 905, y: 174 },
  partner: { x: 905, y: 40 },
};

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Null when `from` may send to `to`; otherwise why not. */
export function linkProblem(design: LabDesign, from: string, to: string): string | null {
  if (from === to) return "A part can't send to itself.";
  const a = design.parts.find((p) => p.id === from);
  const b = design.parts.find((p) => p.id === to);
  if (!a || !b) return "That part isn't on the canvas.";
  if (PARTS[a.kind].sendsTo.includes(b.kind)) return null;
  return `${cap(PARTS[a.kind].noun)} can't send to ${PARTS[b.kind].noun}.`;
}
