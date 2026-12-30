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

/** The saved state for a challenge; a design that no longer fits gives the starting one, keeping the pass. */
export async function loadSave(store: Store, challenge: LabChallenge): Promise<LabSave> {
  const raw = await store.getPref<unknown>(labKey(challenge.id), null);
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { design: normalise(o.design, challenge.start), passed: o.passed === true, touched: o.touched === true };
}

export function writeSave(store: Store, id: string, save: LabSave): Promise<void> {
  return store.setPref(labKey(id), save);
}

export type LabStatus = "Not started" | "In progress" | "Passed ✓";

export const labStatus = (s: LabSave): LabStatus => (s.passed ? "Passed ✓" : s.touched ? "In progress" : "Not started");
