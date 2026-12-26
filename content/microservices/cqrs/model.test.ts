import { formatOutput } from "@tintelix/schema/format";
import { cqrsModel } from "./model";

const run = (extra: Record<string, number> = {}) => cqrsModel.run({ ...cqrsModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("CQRS model", () => {
  it("6,000 views a minute of a 4-table join at 40 ms is 4 min of database work every minute: 4 cores", () => {
    expect([run().joinTables, run().readRatio, run().joinCores]).toEqual([4, 150, 4]);
    expect([show({}, "joinMs"), show({}, "joinSec"), show({}, "readMs"), show({}, "readSec")]).toEqual(["40 ms", "4 min", "2 ms", "12 s"]);
    expect([show({ viewsPerMin: 1000 }, "joinSec"), show({ viewsPerMin: 1000 }, "joinCores"), show({ viewsPerMin: 1000 }, "readSec")]).toEqual(["40 s", "0.7", "2 s"]);
    expect([show({ viewsPerMin: 20_000 }, "joinSec"), show({ viewsPerMin: 20_000 }, "joinCores"), show({ viewsPerMin: 20_000 }, "readSec")]).toEqual(["13 min", "13", "40 s"]);
  });

  it("has two read models fed by 40 OrderPlaced events a minute", () => {
    expect([run().readModels, run().ordersPerMin]).toEqual([2, 40]);
  });

  it("with 500 ms of lag, 25% of shoppers looking within 2 s miss their new order: 10 a minute; showing their own write fixes it", () => {
    expect([run().missingPct, run().missingPerMin, run().exampleReadMs, run().missingFixedPct]).toEqual([25, 10, 250, 0]);
    expect(show({}, "lookSec")).toBe("2 s");
    expect([run({ lagMs: 50 }).missingPct, run({ lagMs: 50 }).missingPerMin]).toEqual([2.5, 1]);
    expect([run({ lagMs: 2000 }).missingPct, run({ lagMs: 2000 }).missingPerMin]).toEqual([100, 40]);
    expect(show({ lagMs: 50 }, "missingPct")).toBe("2.5%");
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).cqrsStage)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ lagMs: 9000 }).missingPct).toBe(100);
    expect(run({ lagMs: -5 }).missingPct).toBe(0);
    expect(run({ viewsPerMin: Number.NaN }).joinCores).toBe(4);
    expect(run({ mode: 9 }).mode).toBe(4);
  });
});
