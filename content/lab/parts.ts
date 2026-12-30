import type { LabDesign, LabPartKind } from "@tintelix/schema";
import appServer from "../components/app-server.json";
import cache from "../components/cache.json";
import database from "../components/database.json";
import loadBalancer from "../components/load-balancer.json";
import users from "../components/users.json";

export interface PartInfo {
  /** The part's name, as on its button. */
  name: string;
  /** How a group of its machines is named: "app servers". */
  plural: string;
  /** With an article, for sentences: "a cache", "app servers". */
  noun: string;
  /** Its card on the Components page, and that card's one line. */
  component: string;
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
  users: part({ name: "Users", plural: "users", noun: "users", component: "users", oneLine: users.oneLine, workers: 0, workMs: 0, maxMachines: 0, sendsTo: ["lb", "app"], source: "The challenge's traffic." }),
  lb: part({ name: "Load balancer", plural: "load balancers", noun: "a load balancer", component: "load-balancer", oneLine: loadBalancer.oneLine, workers: 16, workMs: 0.32, maxMachines: 4, sendsTo: ["app"], source: "Components: under 1 ms added. The 50,000 a second and 16 at once are assumed for the Lab." }),
  app: part({ name: "App server", plural: "app servers", noun: "app servers", component: "app-server", oneLine: appServer.oneLine, workers: 8, workMs: 5, maxMachines: 20, sendsTo: ["cache", "db"], source: "Scaling lesson: 200 requests a second per core, on 8-core machines." }),
  cache: part({ name: "Cache", plural: "cache machines", noun: "a cache", component: "cache", oneLine: cache.oneLine, workers: 50, workMs: 0.5, maxMachines: 8, sendsTo: ["db"], source: "Components: about 0.5 ms to read from memory. The 100,000 a second and 50 at once are assumed for the Lab." }),
  db: part({ name: "Database", plural: "database machines", noun: "a database", component: "database", oneLine: database.oneLine, workers: 10, workMs: 2, maxMachines: 6, sendsTo: [], source: "Replication lesson: 5,000 a second per machine. Components: a simple indexed read takes 1–10 ms. The 10 at once is assumed for the Lab." }),
};

/** The canvas, in world units, and the size of a box on it. */
export const WORLD = { w: 900, h: 420 };
export const BOX = { w: 170, h: 72 };

/** Where each kind of part goes when it's added with a button. */
export const SLOTS: Record<LabPartKind, { x: number; y: number }> = {
  users: { x: 24, y: 174 },
  // Below the Users → App server wire, so a balancer that isn't connected yet doesn't look connected.
  lb: { x: 230, y: 300 },
  app: { x: 436, y: 174 },
  cache: { x: 680, y: 70 },
  db: { x: 680, y: 278 },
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
