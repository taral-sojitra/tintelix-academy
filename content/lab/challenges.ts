import type { LabChallenge, LabDesign, LabPartKind } from "@tintelix/schema";
import { SLOTS } from "./parts";

/** A design from machine counts and links written "from>to", each part at its usual place. */
function design(machines: Partial<Record<LabPartKind, number>>, links: string[]): LabDesign {
  const parts: LabDesign["parts"] = [{ id: "users", kind: "users", machines: 0, ...SLOTS.users }];
  for (const [kind, n] of Object.entries(machines) as [LabPartKind, number][]) parts.push({ id: kind, kind, machines: n, ...SLOTS[kind] });
  return { parts, links: links.map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })) };
}

/** Module 1–2's building blocks under a read-heavy rush: a load balancer, enough app servers and a cache. */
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
  start: design({ app: 1, db: 1 }, ["users>app", "app>db"]),
  // The Caching lesson's diagram: a balancer in front of the app servers, cache-aside reads.
  reference: design({ lb: 1, app: 5, cache: 1, db: 1 }, ["users>lb", "lb>app", "app>cache", "app>db"]),
  lessons: [
    { subject: "system-design", slug: "load-balancing" },
    { subject: "system-design", slug: "vertical-horizontal-scaling" },
    { subject: "system-design", slug: "caching" },
    { subject: "system-design", slug: "replication" },
    { subject: "system-design", slug: "queueing" },
  ],
};

export const labChallenges: LabChallenge[] = [recipeRush];

export function getLabChallenge(id: string): LabChallenge | undefined {
  return labChallenges.find((c) => c.id === id);
}
