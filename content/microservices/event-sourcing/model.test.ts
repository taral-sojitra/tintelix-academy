import { formatOutput } from "@tintelix/schema/format";
import { eventSourcingModel } from "./model";

const run = (extra: Record<string, number> = {}) => eventSourcingModel.run({ ...eventSourcingModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("event sourcing model", () => {
  it("the balance is the fold of the account's events: 5,000 − 1,200 + 800 − 2,150 = 2,450", () => {
    const d = run();
    expect([d.amt1, d.amt2, d.amt3, d.amt4]).toEqual([5000, 1200, 800, 2150]);
    expect([d.bal1, d.bal2, d.bal3, d.bal4, d.balance]).toEqual([5000, 3800, 4600, 2450, 2450]);
    expect(d.bal4).toBe(d.amt1! - d.amt2! + d.amt3! - d.amt4!);
    expect(d.exampleEvents).toBe(5);
    expect(show({}, "balance")).toBe("2,450");
  });

  it("replaying 20,000 events at 0.02 ms each takes 400 ms", () => {
    expect([show({}, "loadMs"), show({ eventCount: 1000 }, "loadMs"), show({ eventCount: 50_000 }, "loadMs")]).toEqual(["400 ms", "20 ms", "1000 ms"]);
  });

  it("a snapshot every 1,000 events cuts a load to at most 1,000 events, 20 ms, and is never slower than a full replay", () => {
    expect([run().snapTail, run().snapLoadMs, run().snapshots]).toEqual([1000, 20, 20]);
    expect([run({ snapshotEvery: 100 }).snapLoadMs, run({ snapshotEvery: 5000 }).snapLoadMs]).toEqual([2, 100]);
    const tiny = run({ eventCount: 1000, snapshotEvery: 5000 });
    expect([tiny.snapTail, tiny.snapLoadMs, tiny.loadMs, tiny.snapshots]).toEqual([1000, 20, 20, 0]);
    expect([tiny.hasSnapshot, tiny.noSnapshot, run().hasSnapshot, run().noSnapshot]).toEqual([0, 1, 1, 0]);
    for (const eventCount of [1000, 20_000, 50_000]) for (const snapshotEvery of [100, 1000, 5000]) {
      const d = run({ eventCount, snapshotEvery });
      expect(d.snapLoadMs).toBeLessThanOrEqual(d.loadMs!);
    }
  });

  it("the ₹800 deposit should have been ₹80: a correction of 720 leaves 1,730, and the fold still holds", () => {
    const d = run();
    expect([d.rightAmt, d.correction, d.corrected]).toEqual([80, 720, 1730]);
    expect(d.correction).toBe(d.amt3! - d.rightAmt!);
    expect(d.corrected).toBe(d.amt1! - d.amt2! + d.rightAmt! - d.amt4!);
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4, 5].map((mode) => run({ mode }).accountStage)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ eventCount: -4 }).loadMs).toBe(0);
    expect(run({ snapshotEvery: 0 }).snapshots).toBe(20_000);
    expect(run({ eventCount: Number.NaN }).loadMs).toBe(400);
    expect(run({ mode: 11 }).mode).toBe(5);
  });
});
