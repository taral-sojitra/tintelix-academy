import type { LabChallenge, LabDesign, LabPart, LabPartKind } from "@tintelix/schema";
import { DEFAULT_PARTS, SLOTS } from "./parts";

/**
 * A design from machine counts (`db: [shards, machines]` shards it) and links written "from>to", each
 * part at its usual place; `set` turns on a part's switches.
 */
function design(
  machines: Partial<Record<Exclude<LabPartKind, "users" | "db">, number>> & { db?: number | [number, number] },
  links: string[],
  set: Partial<Record<LabPartKind, Partial<LabPart>>> = {},
): LabDesign {
  const parts: LabDesign["parts"] = [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [Exclude<LabPartKind, "users">, number | [number, number]][])
    parts.push({ ...(Array.isArray(n) ? { id: kind, kind, machines: n[1], shards: n[0], ...SLOTS[kind] } : { id: kind, kind, machines: n, ...SLOTS[kind] }), ...set[kind] });
  return { parts, links: links.map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })) };
}

/** Every challenge starts as the site on one app server and one database. */
const START = () => design({ app: 1, db: 1 }, ["users>app", "app>db"]);
const sd = (slug: string) => ({ subject: "system-design", slug });

/** Measuring systems: estimate the traffic, and see p99 double as app servers near full. A cache answers nothing. */
export const examResults: LabChallenge = {
  id: "exam-results",
  title: "Exam results: 10 am",
  oneLine: "3.6 million students check their results in ten minutes. Answer every one of them quickly.",
  brief: [
    "At 10 am, exam results go live. 3.6 million students check theirs in the first ten minutes: 3,600,000 ÷ 600 seconds is 6,000 requests a second.",
    "Each student looks up only their own result, once, so a cache would answer almost nothing.",
  ],
  traffic: { reads: 6000, writes: 0, hitRate: 0 },
  goals: { p99Ms: 35, machines: 9 },
  start: START(),
  reference: design({ lb: 1, app: 5, db: 3 }, ["users>lb", "lb>app", "app>db"]),
  lessons: [sd("estimation"), sd("latency-percentiles"), sd("queueing"), sd("replication")],
};

/** Scaling out: no single point of failure. Two balancers, a spare app server, a replica to fail over to. */
export const paymentsFailover: LabChallenge = {
  id: "payments-failover",
  title: "Payments: a machine dies",
  oneLine: "3,600 payment requests a second, and any machine can fail. Keep going when one does.",
  brief: [
    "A payments API takes 3,000 balance checks and 600 payments a second, all day.",
    "Machines fail: a disk dies, a deploy goes wrong. Keep every goal with any one machine down.",
    "Every check is for a different account, so a cache would answer almost nothing.",
  ],
  traffic: { reads: 3000, writes: 600, hitRate: 0 },
  goals: { p99Ms: 35, machines: 8, oneDown: true },
  start: START(),
  reference: design({ lb: 2, app: 4, db: 2 }, ["users>lb", "lb>app", "app>db"]),
  lessons: [sd("load-balancing"), sd("health-checks"), sd("replication"), sd("availability")],
};

/** Speed: a read-heavy rush needs a load balancer, enough app servers and a cache. */
export const recipeRush: LabChallenge = {
  id: "recipe-rush",
  title: "Recipe site: dinner rush",
  oneLine: "6,000 people a second open recipes at dinner time. Keep the site up and fast.",
  brief: [
    "Every evening at 7, 6,000 people a second open recipes and 300 a second save one or post a review.",
    "Most of them open the same few hundred popular recipes, so a cache would answer 90% of reads.",
    "Today the site runs on one app server and one database, and dinner time takes it down. Make it hold.",
  ],
  traffic: { reads: 6000, writes: 300, hitRate: 0.9 },
  goals: { p99Ms: 50, machines: 8 },
  start: START(),
  // The Caching lesson's diagram: a balancer in front of the app servers, cache-aside reads.
  reference: design({ lb: 1, app: 5, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]),
  lessons: [sd("load-balancing"), sd("vertical-horizontal-scaling"), sd("caching"), sd("replication"), sd("queueing")],
};

/** Data storage: writes outgrow one primary. Replicas copy every write and caches only answer reads; shards split the writes. */
export const deliveryTracking: LabChallenge = {
  id: "delivery-tracking",
  title: "Delivery tracking",
  oneLine: "10,000 riders send their location every second. Store every one.",
  brief: [
    "10,000 delivery riders send their location every second, and customers check where their order is 1,000 times a second.",
    "Every location is a write, and one database machine takes about 5,000 a second. A read replica copies every write, and a cache only answers reads.",
  ],
  traffic: { reads: 1000, writes: 10000, hitRate: 0.5 },
  goals: { p99Ms: 35, machines: 13 },
  shards: true,
  start: START(),
  reference: design({ lb: 1, app: 9, db: [3, 1] }, ["users>lb", "lb>app", "app>db"]),
  lessons: [sd("sharding"), sd("consistent-hashing"), sd("replication")],
};

/** Consistency: reads must be fresh, so no cache and no replicas; shards carry the load instead. */
export const walletFresh: LabChallenge = {
  id: "wallet-fresh",
  title: "Wallet: never show an old balance",
  oneLine: "8,000 requests a second, and a balance must never be out of date.",
  brief: [
    "A wallet app shows balances 6,000 times a second, and 2,000 payments a second change them. After a payment, the very next look must show the new balance.",
    "Most people check the same balance again and again, so a cache would answer 80% of reads, but a cache or a read replica can be a moment behind the primary.",
  ],
  traffic: { reads: 6000, writes: 2000, hitRate: 0.8 },
  goals: { p99Ms: 35, machines: 9, freshReads: true },
  shards: true,
  start: START(),
  reference: design({ lb: 1, app: 6, db: [2, 1] }, ["users>lb", "lb>app", "app>db"]),
  lessons: [sd("consistency-models"), sd("replication"), sd("caching"), sd("sharding"), sd("cap-theorem")],
};

/** Messaging and reliability: slow work goes on a queue for workers, off the request path. */
export const orderEmails: LabChallenge = {
  id: "order-emails",
  title: "Order confirmations",
  oneLine: "500 orders a second, each with a confirmation email. Don't make customers wait for it.",
  brief: [
    "A shop serves 2,500 page views and takes 500 orders a second.",
    "Every order sends a confirmation email, and the email provider takes about 40 ms to accept each one. Customers shouldn't wait for it.",
  ],
  traffic: { reads: 2500, writes: 500, hitRate: 0, job: { ms: 40, noun: "email" } },
  goals: { p99Ms: 35, machines: 9 },
  parts: ["lb", "app", "db", "queue", "workers"],
  start: START(),
  reference: design({ lb: 1, app: 3, db: 1, queue: 1, workers: 3 }, ["users>lb", "lb>app", "app>db", "app>queue", "queue>workers"]),
  lessons: [sd("message-queues"), sd("idempotency"), sd("fan-out")],
};

/** Services: an API gateway's rate limit turns a flooding client away at the door. */
export const apiFlood: LabChallenge = {
  id: "api-flood",
  title: "Public API: one client floods it",
  oneLine: "One client's buggy script sends 20,000 requests a second. Keep serving everyone else.",
  brief: [
    "A public API serves 2,000 reads and 400 writes a second from thousands of clients.",
    "Today one client's buggy script sends 20,000 requests a second. Keep serving everyone else.",
  ],
  traffic: { reads: 2000, writes: 400, hitRate: 0, flood: 20000 },
  goals: { p99Ms: 35, machines: 5 },
  parts: ["lb", "gateway", "app", "db"],
  start: START(),
  reference: design({ gateway: 2, app: 2, db: 1 }, ["users>gateway", "gateway>app", "app>db"], { gateway: { limit: true } }),
  lessons: [sd("api-gateway"), sd("rate-limiting")],
};

/** Staying up: a circuit breaker stops a slow partner tying up every app server. */
export const partnerBreaker: LabChallenge = {
  id: "partner-breaker",
  title: "Checkout: the partner slows down",
  oneLine: "The payment partner takes 2 seconds to answer today. Keep the shop up anyway.",
  brief: [
    "A shop serves 2,500 page views and 500 checkouts a second. Each checkout calls the payment partner, which usually answers in 50 ms.",
    "Today it takes 2 seconds and then times out. Keep the shop up: a checkout can say 'payment pending, we'll email you' instead.",
  ],
  traffic: { reads: 2500, writes: 500, hitRate: 0, partner: { slowMs: 2000 } },
  goals: { p99Ms: 35, machines: 5 },
  parts: ["lb", "app", "db"],
  start: design({ app: 1, db: 1, partner: 0 }, ["users>app", "app>db", "app>partner"]),
  reference: design({ lb: 1, app: 3, db: 1, partner: 0 }, ["users>lb", "lb>app", "app>db", "app>partner"], { app: { breaker: true } }),
  lessons: [sd("retries-and-circuit-breakers"), sd("availability")],
};

/** In module order: Measuring systems, Scaling out, Speed, Data storage, Consistency, Messaging and reliability, Services, Staying up. */
export const labChallenges: LabChallenge[] = [examResults, paymentsFailover, recipeRush, deliveryTracking, walletFresh, orderEmails, apiFlood, partnerBreaker];

export function getLabChallenge(id: string): LabChallenge | undefined {
  return labChallenges.find((c) => c.id === id);
}

/** The parts a challenge's palette offers. */
export const offeredParts = (c: LabChallenge): LabPartKind[] => c.parts ?? DEFAULT_PARTS;
