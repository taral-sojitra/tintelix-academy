import { formatOutput } from "@tintelix/schema/format";
import { boundariesModel } from "./model";

const run = (extra: Record<string, number> = {}) => boundariesModel.run({ ...boundariesModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("service boundaries model", () => {
  it("split by layer, each of 20 changes touches all 3 services: 60 deploys, 20 changes needing more than one team", () => {
    const d = run();
    expect([d.layerServices, d.layerDeploys]).toEqual([3, 60]);
    expect(d).not.toHaveProperty("layerCoordinated");
  });

  it("split by layer, a 3-item checkout makes 9 network calls: storefront to logic, two lookups an item, two writes", () => {
    expect(run().layerCalls).toBe(9);
    expect(run().layerDataCalls).toBe(8);
    expect(run({ cartItems: 1 }).layerCalls).toBe(5);
    expect(run({ cartItems: 10 }).layerCalls).toBe(23);
  });

  it("split by capability with 10% of changes crossing two areas: 1.1 services a change, 22 deploys, 2 changes needing two teams, 2 calls", () => {
    const d = run();
    expect(show({}, "capServices")).toBe("1.1");
    expect([d.capDeploys, d.capCoordinated, d.capCalls]).toEqual([22, 2, 2]);
    expect(run({ cartItems: 10 }).capCalls).toBe(2);
  });

  it("wrong lines: at 50% crossing, 10 changes need two teams and there are 30 deploys; at 80%, 16 and 36", () => {
    expect([run({ crossPct: 50 }).capCoordinated, run({ crossPct: 50 }).capDeploys]).toEqual([10, 30]);
    expect(show({ crossPct: 50 }, "capServices")).toBe("1.5");
    expect([run({ crossPct: 80 }).capCoordinated, run({ crossPct: 80 }).capDeploys]).toEqual([16, 36]);
    expect(run({ crossPct: 0 }).capDeploys).toBe(20);
    expect([run().chatWeight, run({ crossPct: 50 }).chatWeight]).toEqual([0.4, 2]);
  });

  it("one shared Product has 9 fields; each of the 4 contexts needs at most 3", () => {
    expect([run().sharedFields, run().contextFields, run().contexts]).toEqual([9, 3, 4]);
  });

  it("tells the widgets which split and which Product to show in each mode", () => {
    expect([0, 1, 2, 3].map((mode) => [run({ mode }).split, run({ mode }).contextStage])).toEqual([[0, 0], [1, 0], [1, 1], [1, 1]]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ crossPct: 250 }).capCoordinated).toBe(20);
    expect(run({ crossPct: -5 }).capDeploys).toBe(20);
    expect(run({ cartItems: Number.NaN }).layerCalls).toBe(9);
    expect(run({ cartItems: 0 }).layerCalls).toBe(5);
    expect(run({ changesPerWeek: 0 }).layerDeploys).toBe(3);
    expect(run({ mode: 9 }).mode).toBe(3);
    expect(Number.isFinite(run({ changesPerWeek: Number.NaN }).capServices)).toBe(true);
  });
});
