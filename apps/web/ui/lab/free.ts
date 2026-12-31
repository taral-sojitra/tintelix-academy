import { SLOTS } from "@tintelix/content/lab";
import type { LabDesign, LabPartKind, LabTraffic } from "@tintelix/schema";
import { normalise } from "./design";

/** Free build offers every part (the partner comes with the partner extra). */
export const FREE_PARTS: LabPartKind[] = ["lb", "gateway", "app", "cache", "db", "queue", "workers"];

/** Users → App server ×1 → Database ×1, at their slots. */
export const FREE_START: LabDesign = {
  parts: [
    { id: "users", kind: "users", machines: 0, ...SLOTS.users },
    { id: "app", kind: "app", machines: 1, ...SLOTS.app },
    { id: "db", kind: "db", machines: 1, ...SLOTS.db },
  ],
  links: [
    { from: "users", to: "app" },
    { from: "app", to: "db" },
  ],
};

export const FREE_TRAFFIC: LabTraffic = { reads: 2000, writes: 200, hitRate: 0.8 };

/** Where each extra starts when it's switched on. */
export const EXTRA_START = { emailMs: 40, flood: 20000, partnerMs: 2000 };

/** What free build keeps and a share link carries. */
export interface FreeState {
  design: LabDesign;
  traffic: LabTraffic;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : lo)));

/** Traffic kept within the panel's ranges, in whole numbers, with the hit rate a whole percent. */
export function clampTraffic(t: LabTraffic): LabTraffic {
  return {
    reads: clamp(t.reads, 1, 100000),
    writes: clamp(t.writes, 0, 50000),
    hitRate: clamp(t.hitRate * 100, 0, 100) / 100,
    ...(t.job ? { job: { ms: clamp(t.job.ms, 1, 1000), noun: "email" } } : {}),
    ...(t.flood ? { flood: clamp(t.flood, 1, 100000) } : {}),
    ...(t.partner ? { partner: { slowMs: clamp(t.partner.slowMs, 1, 10000) } } : {}),
  };
}

/** A design repaired to free build's rules: every part and shards allowed, the partner exactly when the traffic has one. */
export const fitFree = (raw: unknown, traffic: LabTraffic): LabDesign => normalise(raw, FREE_START, { shards: true, parts: FREE_PARTS, partner: !!traffic.partner });
