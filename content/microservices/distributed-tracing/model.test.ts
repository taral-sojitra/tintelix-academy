import { formatOutput } from "@tintelix/schema/format";
import { tracingModel } from "./model";

const run = (extra: Record<string, number> = {}) => tracingModel.run({ ...tracingModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);
/** Each span's parent: gateway ← orders ← pricing, stock, payments, shipping-quote; payments ← fraud-check. */
const PARENT: Record<number, number> = { 2: 1, 3: 2, 4: 2, 5: 2, 6: 5, 7: 2 };

describe("distributed tracing model", () => {
  it("a slow checkout takes 1830 ms; the fast path 240 ms; 2% go to the fraud scorer", () => {
    expect([show({}, "totalMs"), show({}, "fastTotalMs"), show({}, "slowSharePct"), run().spans]).toEqual(["1830 ms", "240 ms", "2%", 7]);
    expect([run({ fraudMs: 100 }).totalMs, run({ fraudMs: 2000 }).totalMs]).toEqual([340, 2240]);
  });

  it("lays the spans out one after another: pricing, stock, payments with fraud-check inside, then the shipping quote", () => {
    const d = run({ mode: 1 });
    const spans = [1, 2, 3, 4, 5, 6, 7].map((i) => [d[`s${i}StartMs`], d[`s${i}DurMs`]]);
    expect(spans).toEqual([[0, 1830], [10, 1810], [20, 40], [70, 70], [150, 1620], [160, 1590], [1780, 30]]);
    expect(d.s1DurMs).toBe(d.totalMs);
  });

  it("every child span sits inside its parent, sequential or parallel, at every fraud-check time", () => {
    for (const mode of [1, 3]) {
      for (let fraudMs = 100; fraudMs <= 2000; fraudMs += 50) {
        const d = run({ mode, fraudMs });
        for (const [child, parent] of Object.entries(PARENT)) {
          const [cs, cd, ps, pd] = [d[`s${child}StartMs`]!, d[`s${child}DurMs`]!, d[`s${parent}StartMs`]!, d[`s${parent}DurMs`]!];
          expect(cs, `mode ${mode} ${fraudMs} span ${child}`).toBeGreaterThanOrEqual(ps);
          expect(cs + cd, `mode ${mode} ${fraudMs} span ${child}`).toBeLessThanOrEqual(ps + pd);
        }
      }
    }
  });

  it("names fraud-check the slow hop: the most time of its own at every setting", () => {
    for (let fraudMs = 100; fraudMs <= 2000; fraudMs += 50) {
      const d = run({ mode: 1, fraudMs });
      const self = (i: number) => d[`s${i}DurMs`]! - Object.entries(PARENT).filter(([, p]) => p === i).reduce((a, [c]) => a + d[`s${c}DurMs`]!, 0);
      const best = [1, 2, 3, 4, 5, 6, 7].reduce((a, i) => (self(i) > self(a) ? i : a), 1);
      expect([d.slowSpan, best, d.slowSelfMs]).toEqual([6, 6, fraudMs]);
    }
    expect(run().otherMs).toBe(240);
  });

  it("names fraud-check the slow hop in the parallel layout too, counting overlapping children once", () => {
    for (let fraudMs = 100; fraudMs <= 2000; fraudMs += 50) {
      const d = run({ mode: 3, fraudMs });
      const covered = (i: number) => {
        const kids = Object.entries(PARENT).filter(([, p]) => p === i).map(([c]) => [d[`s${c}StartMs`]!, d[`s${c}StartMs`]! + d[`s${c}DurMs`]!] as const).sort((a, b) => a[0] - b[0]);
        let total = 0;
        let end = -Infinity;
        for (const [s, e] of kids) {
          if (e <= end) continue;
          total += e - Math.max(s, end);
          end = e;
        }
        return total;
      };
      const self = (i: number) => d[`s${i}DurMs`]! - covered(i);
      const best = [1, 2, 3, 4, 5, 6, 7].reduce((a, i) => (self(i) > self(a) ? i : a), 1);
      expect(best, `fraudMs ${fraudMs}`).toBe(6);
    }
  });

  it("every service on the slow path shows a slow p99, because each waits on the one below", () => {
    expect([show({}, "ordersP99Ms"), show({}, "paymentsP99Ms")]).toEqual(["1810 ms", "1620 ms"]);
    expect([run({ mode: 3 }).ordersP99Ms, run({ fraudMs: 100 }).paymentsP99Ms]).toEqual([1810, 130]);
  });

  it("calling pricing, stock and the shipping quote at once saves 90 ms: 1740 ms", () => {
    const d = run({ mode: 3 });
    expect([d.s3StartMs, d.s4StartMs, d.s7StartMs, d.s5StartMs, d.s1DurMs]).toEqual([20, 20, 20, 100, 1740]);
    expect([run().parTotalMs, run().savedMs]).toEqual([1740, 90]);
  });

  it("head sampling 1% keeps 400 of 40,000 slow traces in 70 MB; tail sampling keeps all of them in 209 MB", () => {
    const d = run();
    expect([d.requestsPerDay, d.fullMb, d.headMb, d.slowPerDay, d.headSlowKept, d.tailSlowKept, d.tailMb]).toEqual([2_000_000, 7000, 70, 40_000, 400, 40_000, 209]);
    const twenty = run({ samplePct: 20 });
    expect([twenty.headMb, twenty.headSlowKept, twenty.tailSlowKept, twenty.tailMb]).toEqual([1400, 8000, 40_000, 1512]);
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4, 5].map((mode) => run({ mode }).traceStage)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ fraudMs: -50 }).slowSelfMs).toBe(0);
    expect(run({ samplePct: 400 }).headSlowKept).toBe(40_000);
    expect(run({ fraudMs: Number.NaN }).totalMs).toBe(1830);
    expect(run({ mode: 9 }).mode).toBe(5);
  });
});
