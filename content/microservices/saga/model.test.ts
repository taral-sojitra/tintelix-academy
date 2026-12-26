import { formatOutput } from "@tintelix/schema/format";
import { sagaModel } from "./model";

const run = (extra: Record<string, number> = {}) => sagaModel.run({ ...sagaModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("saga model", () => {
  it("2% of 57,600 orders a day fail at Shipping: 1,152 left charged and reserved without a saga", () => {
    expect([run().ordersPerDay, run().failedPerDay, run().halfDone]).toEqual([57_600, 1152, 1152]);
    expect([run({ shipFailPct: 0.5 }).failedPerDay, run({ shipFailPct: 10 }).failedPerDay]).toEqual([288, 5760]);
  });

  it("with compensations no order is left half done, at two compensations per failed order", () => {
    for (const mode of [1, 2, 3, 4]) expect(run({ mode }).halfDone).toBe(0);
    expect(run({ mode: 1 }).compensationsPerDay).toBe(2304);
    expect([run().sagaSteps, run().undoSteps, run().choreoParts, run().sagaEvents]).toEqual([3, 2, 3, 6]);
  });

  it("a 60-min provider outage hits 48 refunds; backing off for 31 min saves all but 23", () => {
    expect([run().refundsPerMin, run().refundsHit, run().parkedRefunds]).toEqual([0.8, 48, 23]);
    expect(show({}, "retryWindowSec")).toBe("31 min");
    expect([run({ outageMin: 5 }).refundsHit, run({ outageMin: 5 }).parkedRefunds]).toEqual([4, 0]);
    expect([run({ outageMin: 120 }).refundsHit, run({ outageMin: 120 }).parkedRefunds]).toEqual([96, 71]);
    expect(run({ outageMin: 30 }).parkedRefunds).toBe(0);
  });

  it("tells the scene its stage and the story's failure", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).sagaStage)).toEqual([0, 1, 2, 3, 4]);
    expect(run().storyFailPct).toBe(100);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ shipFailPct: -3 }).failedPerDay).toBe(0);
    expect(run({ shipFailPct: 400 }).failedPerDay).toBe(57_600);
    expect(run({ outageMin: -10 }).refundsHit).toBe(0);
    expect(run({ ordersPerMin: Number.NaN }).ordersPerDay).toBe(57_600);
    expect(run({ mode: 7 }).mode).toBe(4);
  });
});
