import { formatOutput } from "@tintelix/schema/format";
import { syncAsyncModel } from "./model";

const run = (extra: Record<string, number> = {}) => syncAsyncModel.run({ ...syncAsyncModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("sync vs async model", () => {
  it("a checkout that waits on Payments, Stock and Email takes 480 ms; publishing an event instead takes 182 ms", () => {
    expect([run().syncMs, run().asyncMs, run().checkoutMs, run().timeoutPct]).toEqual([480, 182, 480, 0]);
    expect(run({ mode: 2 }).checkoutMs).toBe(182);
  });

  it("a 2.5-second email pushes checkout to 2,680 ms, past the gateway's 2,000 ms: every checkout times out", () => {
    const d = run({ mode: 1, emailMs: 2500 });
    expect([d.syncMs, d.timeoutMs, d.timeoutPct, d.answerPct]).toEqual([2680, 2000, 100, 0]);
    expect(run().answerPct).toBe(100);
  });

  it("times out only once the chain passes 2,000 ms", () => {
    expect([run({ mode: 1, emailMs: 1820 }).syncMs, run({ mode: 1, emailMs: 1820 }).timeoutPct]).toEqual([2000, 0]);
    expect([run({ mode: 1, emailMs: 1830 }).syncMs, run({ mode: 1, emailMs: 1830 }).timeoutPct]).toEqual([2010, 100]);
  });

  it("once email reads an event, its speed no longer reaches checkout", () => {
    const d = run({ mode: 2, emailMs: 5000 });
    expect([d.checkoutMs, d.timeoutPct, d.async]).toEqual([182, 0, 1]);
  });

  it("four services must be up for a sync checkout (99.6%), three for an async one (99.7%)", () => {
    expect([run().syncServices, run().asyncServices]).toEqual([4, 3]);
    expect(show({}, "syncAvail")).toBe("99.6%");
    expect(show({}, "asyncAvail")).toBe("99.7%");
  });

  it("with Email down for 10 minutes, 400 messages wait and drain in 2.5 minutes; a sync chain would have failed 400 checkouts", () => {
    const d = run({ mode: 3 });
    expect([d.backlog, d.syncFailed, d.emailDown]).toEqual([400, 400, 1]);
    expect(show({ mode: 3 }, "catchUpMin")).toBe("2.5");
    expect(run({ mode: 3, downMin: 1 }).backlog).toBe(40);
    expect(run({ mode: 2 }).emailDown).toBe(0);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ emailMs: -50 }).syncMs).toBeGreaterThan(180);
    expect(run({ emailMs: Number.NaN }).syncMs).toBe(480);
    expect(Number.isFinite(run({ mode: 3, ordersPerMin: 500 }).catchUpMin)).toBe(true);
    expect(run({ mode: 3, downMin: 1e9 }).backlog).toBeLessThan(1e9);
    expect(run({ mode: 11 }).mode).toBe(4);
  });
});
