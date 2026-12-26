import { formatOutput } from "@tintelix/schema/format";
import { meshModel } from "./model";

const run = (extra: Record<string, number> = {}) => meshModel.run({ ...meshModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("service mesh model", () => {
  it("12 services each writing retries, timeouts, TLS and metrics is 48 places in 3 languages; the mesh makes it 1", () => {
    expect([run().services, run().concerns, run().placesInCode, run().languages, run().placesInMesh]).toEqual([12, 4, 48, 3, 1]);
  });

  it("one of 3 Stock pods failing 60% fails 20% of calls; two retries leave 0.8%, for 24% more calls", () => {
    expect([run().stockPods, run().failOncePct, run().failRetriedPct, run().extraCallsPct]).toEqual([3, 20, 0.8, 24]);
    expect([show({}, "failOncePct"), show({}, "failRetriedPct")]).toEqual(["20%", "0.8%"]);
    expect([run({ badFailPct: 100 }).failOncePct, run({ badFailPct: 100 }).failRetriedPct, run({ badFailPct: 100 }).extraCallsPct]).toEqual([33.3, 3.7, 44]);
    expect([run({ badFailPct: 30 }).failOncePct, run({ badFailPct: 30 }).failRetriedPct, run({ badFailPct: 30 }).extraCallsPct]).toEqual([10, 0.1, 11]);
    for (let p = 30; p <= 100; p += 10) expect(run({ badFailPct: p }).failRetriedPct).toBeGreaterThan(0);
    const d = run();
    expect(d.firstTryOkPct! + d.retriedOkPct! + d.failRetriedPct!).toBeCloseTo(100, 5);
    expect([d.ejectAfter, show({}, "ejectSec")]).toEqual([5, "30 s"]);
  });

  it("renews certificates every 24 h", () => {
    expect(show({}, "certTtlSec")).toBe("24 h");
  });

  it("a 5% canary sends 300 of 6,000 calls a minute to v2; its 4% bug costs 12 errors, not 240", () => {
    expect([run().canaryCalls, run().canaryErrors, run().allErrors, run().stablePct, show({}, "canaryErrPct")]).toEqual([300, 12, 240, 95, "4%"]);
    expect([run({ canaryPct: 0 }).canaryCalls, run({ canaryPct: 0 }).canaryErrors, run({ canaryPct: 0 }).stablePct]).toEqual([0, 0, 100]);
    expect([run({ canaryPct: 100 }).canaryCalls, run({ canaryPct: 100 }).canaryErrors, run({ canaryPct: 100 }).stablePct]).toEqual([6000, 240, 0]);
  });

  it("costs 3,000 MB of proxies across 60 pods and about 6 ms over 3 hops", () => {
    expect([run().sidecarMb, run().pods, run().sidecarTotalMb, show({}, "hopAddedMs"), run().hops, show({}, "requestAddedMs")]).toEqual([50, 60, 3000, "2 ms", 3, "6 ms"]);
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4, 5].map((mode) => run({ mode }).meshStage)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ badFailPct: 300 }).failOncePct).toBe(33.3);
    expect(run({ canaryPct: -5 }).canaryCalls).toBe(0);
    expect(run({ canaryPct: Number.NaN }).canaryCalls).toBe(300);
    expect(run({ mode: 9 }).mode).toBe(5);
  });
});
