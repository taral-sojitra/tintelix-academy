import { SLOTS } from "@tintelix/content/lab";
import { LabTraffic as TrafficSchema, type LabDesign, type LabPartKind, type LabTraffic } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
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

/** The traffic panel's steps. */
export const READS = [100, 200, 300, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 15000, 20000, 30000, 50000];
export const WRITES = [0, 10, 50, 100, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000, 20000];
export const HIT_PCT = Array.from({ length: 21 }, (_, i) => i * 5);
export const EMAIL_MS = [5, 10, 20, 40, 80, 100, 200];
export const FLOOD = [1000, 2000, 5000, 10000, 20000, 50000];
export const PARTNER_MS = [50, 100, 200, 500, 1000, 2000, 5000];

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

/** Where the one free design is kept. */
export const freeKey = "lab-free";
const stashKey = "lab-stash:free";

/** Keeps a save that may not have reached the store, in localStorage, as the page is left. */
export function stashFree(s: FreeState): void {
  try {
    localStorage.setItem(stashKey, JSON.stringify(s));
  } catch {
    // Storage blocked or full: the store's own write is all there is.
  }
}

/** Forgets the kept copy: the store has caught up, or the page is alive again after the back-forward cache. */
export function dropFreeStash(): void {
  try {
    localStorage.removeItem(stashKey);
  } catch {
    // Storage blocked: there's no copy to drop.
  }
}

function takeStash(): unknown {
  try {
    const raw = localStorage.getItem(stashKey);
    if (raw === null) return null;
    localStorage.removeItem(stashKey);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** A saved free design and traffic, repaired to free build's rules; null when none was saved or it can't be used. */
function fit(raw: unknown): FreeState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const t = TrafficSchema.safeParse(o.traffic);
  if (!t.success) return null;
  const traffic = clampTraffic(t.data);
  const design = fitFree(o.design, traffic);
  // The repair hands back the starting design itself only when the saved one can't be used at all.
  return design === FREE_START ? null : { design, traffic };
}

/** The free save; a copy kept as the page was last left wins over the store's, and goes into the store. */
export async function loadFree(store: Store): Promise<FreeState | null> {
  const stash = fit(takeStash());
  if (stash) {
    await writeFree(store, stash).catch(() => {});
    return stash;
  }
  return fit(await store.getPref<unknown>(freeKey, null));
}

export function writeFree(store: Store, s: FreeState): Promise<void> {
  return store.setPref(freeKey, s);
}
