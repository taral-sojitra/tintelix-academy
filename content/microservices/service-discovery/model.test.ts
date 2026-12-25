import { formatOutput } from "@tintelix/schema/format";
import { discoveryModel } from "./model";

const run = (extra: Record<string, number> = {}) => discoveryModel.run({ ...discoveryModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("service discovery model", () => {
  it("with old addresses hard-coded, every call to Payments fails: 24,000 over a 20-minute fix at 20 a second", () => {
    expect([run({ mode: 0 }).hardFailPct, run({ mode: 0 }).hardFailed]).toEqual([100, 24_000]);
    expect(run({ mode: 1 }).hardFailPct).toBe(0);
  });

  it("a crashed instance stays listed for the 15 s TTL plus 30 s of cache: 300 calls fail, a third of them in that window", () => {
    const d = run({ mode: 2 });
    expect([d.windowSec, d.crashFailed, d.deadFailPct, d.crashed]).toEqual([45, 300, 100, 1]);
    expect(show({}, "deadSharePct")).toBe("33%");
  });

  it("a 1-second cache cuts the failures to 107 but costs 50 lookups a second from 50 callers, against 1.7", () => {
    expect(show({}, "lookupRate")).toBe("1.7");
    expect([run({ cacheSec: 1 }).lookupRate, run({ cacheSec: 1 }).crashFailed]).toEqual([50, 107]);
    expect(run({ cacheSec: 1, ttlSec: 3 }).crashFailed).toBe(27);
  });

  it("marks the crash only in the crash and tuning steps, and tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).crashed)).toEqual([0, 0, 1, 1, 0]);
    expect([run({ mode: 1 }).alive, run({ mode: 2 }).alive]).toEqual([3, 2]);
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).registryStage)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(Number.isFinite(run({ cacheSec: 0 }).lookupRate)).toBe(true);
    expect(run({ ttlSec: Number.NaN }).windowSec).toBe(45);
    expect(run({ callRate: -3 }).hardFailed).toBeGreaterThanOrEqual(0);
    expect(run({ mode: 8 }).mode).toBe(4);
  });
});
