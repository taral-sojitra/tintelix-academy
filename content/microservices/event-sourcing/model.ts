import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tenth = (v: number) => Math.round(v * 10) / 10;

/** The example account's changes after AccountOpened, in ₹: deposit, withdraw, deposit, withdraw. */
const CHANGES = [5000, -1200, 800, -2150] as const;
/** The third change, the ₹800 deposit, should have been this much. */
const RIGHT_AMOUNT = 80;
/** Reading and applying one event when an account is loaded. */
const APPLY_MS = 0.02;

/**
 * Event sourcing. An account stored as its events (AccountOpened, then deposits and withdrawals) instead of a balance:
 * the balance is the fold of the events. Loading replays `eventCount` events; a snapshot every `snapshotEvery` events
 * leaves at most that many to replay. A wrong deposit is fixed by appending a correction, not by editing.
 * Modes: 0 state only, 1 events, 2 replay, 3 snapshots, 4 projections, 5 corrections.
 */
export const eventSourcingModel: Model = {
  defaults: { eventCount: 20000, snapshotEvery: 1000, mode: 0 },
  run(i) {
    const eventCount = Math.round(clamp(fin(i.eventCount, 20000), 0, 10_000_000));
    const snapshotEvery = Math.round(clamp(fin(i.snapshotEvery, 1000), 1, 10_000_000));
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 5);
    const running = CHANGES.reduce<number[]>((acc, c) => [...acc, (acc.at(-1) ?? 0) + c], []);
    const balance = running.at(-1)!;
    const correction = CHANGES[2] - RIGHT_AMOUNT;
    const snapTail = Math.min(eventCount, snapshotEvery);
    return {
      mode,
      accountStage: mode,
      amt1: Math.abs(CHANGES[0]),
      amt2: Math.abs(CHANGES[1]),
      amt3: Math.abs(CHANGES[2]),
      amt4: Math.abs(CHANGES[3]),
      bal1: running[0]!,
      bal2: running[1]!,
      bal3: running[2]!,
      bal4: running[3]!,
      balance,
      exampleEvents: CHANGES.length + 1,
      eventCount,
      snapshotEvery,
      loadMs: tenth(eventCount * APPLY_MS),
      snapTail,
      snapLoadMs: tenth(snapTail * APPLY_MS),
      snapshots: Math.floor(eventCount / snapshotEvery),
      hasSnapshot: eventCount >= snapshotEvery ? 1 : 0,
      noSnapshot: eventCount >= snapshotEvery ? 0 : 1,
      rightAmt: RIGHT_AMOUNT,
      correction,
      corrected: balance - correction,
    };
  },
};
