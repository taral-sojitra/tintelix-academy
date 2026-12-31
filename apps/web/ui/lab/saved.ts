import { offeredParts } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { normalise } from "./design";

/** What the browser keeps for one challenge. */
export interface LabSave {
  design: LabDesign;
  passed: boolean;
  /** Changed or run at least once. */
  touched: boolean;
}

export const labKey = (id: string) => `lab:${id}`;

const stashKey = (id: string) => `lab-stash:${id}`;

/**
 * Keeps a save that may not have reached the store, in localStorage, which writes at once.
 * Called as the page is left: a reload throws away a store write still in flight.
 */
export function stashSave(id: string, save: LabSave): void {
  try {
    localStorage.setItem(stashKey(id), JSON.stringify(save));
  } catch {
    // Storage blocked or full: the store's own write is all there is.
  }
}

/** Forgets the kept copy: the store has caught up, or the page is alive again after the back-forward cache. */
export function dropStash(id: string): void {
  try {
    localStorage.removeItem(stashKey(id));
  } catch {
    // Storage blocked: there's no copy to drop.
  }
}

function takeStash(id: string): unknown {
  try {
    const raw = localStorage.getItem(stashKey(id));
    if (raw === null) return null;
    localStorage.removeItem(stashKey(id));
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * The saved state for a challenge; a design that no longer fits gives the starting one, keeping the pass.
 * A save kept as the page was last left wins over the store's, and goes into the store.
 */
export async function loadSave(store: Store, challenge: LabChallenge): Promise<LabSave> {
  const stash = takeStash(challenge.id);
  const raw = stash ?? (await store.getPref<unknown>(labKey(challenge.id), null));
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const design = normalise(o.design, challenge.start, { shards: challenge.shards === true, parts: offeredParts(challenge), partner: !!challenge.traffic.partner });
  const save = { design, passed: o.passed === true, touched: o.touched === true };
  if (stash) await writeSave(store, challenge.id, save).catch(() => {});
  return save;
}

export function writeSave(store: Store, id: string, save: LabSave): Promise<void> {
  return store.setPref(labKey(id), save);
}

export type LabStatus = "Not started" | "In progress" | "Passed ✓";

export const labStatus = (s: LabSave): LabStatus => (s.passed ? "Passed ✓" : s.touched ? "In progress" : "Not started");
