import type { DsaRun } from "@tintelix/schema";

/**
 * What the frame bar says when a trace hits the frame limit. Only a run the lesson marks endless on this preset
 * "would never finish"; a slow run, or custom input the lesson can't vouch for, gets no promise either way.
 */
export function stopNote(run: DsaRun, preset: string | null, moves: number): string {
  const endless = run.endless === true || (preset !== null && Array.isArray(run.endless) && run.endless.includes(preset));
  return `Stopped after ${moves} moves: ${endless ? "this would never finish" : "too many to play here"}.`;
}
