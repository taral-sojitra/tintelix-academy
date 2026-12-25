import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Payments runs this many instances. */
const INSTANCES = 3;

/**
 * Service discovery. Orders calls Payments `callRate` times a second. With addresses written in a config file,
 * a deploy that gives Payments new addresses fails every call until the file is fixed and Orders redeployed
 * (`fixMin`). With a registry, instances register themselves; a crashed one stays listed until its heartbeats
 * are missed for `ttlSec`, and Orders' copy of the list can be `cacheSec` older, so for that window a third of
 * the calls go to a dead instance. A shorter cache means more lookups from `callers` Orders instances. Modes:
 * 0 hard-coded, 1 registry, 2 crash, 3 tuning, 4 server-side.
 */
export const discoveryModel: Model = {
  defaults: { callRate: 20, fixMin: 20, ttlSec: 15, cacheSec: 30, callers: 50, mode: 0 },
  run(i) {
    const callRate = clamp(fin(i.callRate, 20), 0, 100_000);
    const fixMin = clamp(fin(i.fixMin, 20), 0, 1440);
    const ttlSec = clamp(fin(i.ttlSec, 15), 1, 3600);
    const cacheSec = clamp(fin(i.cacheSec, 30), 1, 3600);
    const callers = clamp(Math.round(fin(i.callers, 50)), 1, 10_000);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const crashed = mode === 2 || mode === 3;
    const windowSec = ttlSec + cacheSec;
    return {
      mode,
      registryStage: mode,
      callRate,
      fixMin,
      ttlSec,
      cacheSec,
      callers,
      instances: INSTANCES,
      alive: crashed ? INSTANCES - 1 : INSTANCES,
      hardFailPct: mode === 0 ? 100 : 0,
      hardFailed: Math.round(callRate * fixMin * 60),
      windowSec,
      deadSharePct: 100 / INSTANCES,
      crashFailed: Math.round((callRate * windowSec) / INSTANCES),
      deadFailPct: crashed ? 100 : 0,
      crashed: crashed ? 1 : 0,
      lookupRate: callers / cacheSec,
    };
  },
};
