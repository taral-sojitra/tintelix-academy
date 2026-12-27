import { formatOutput } from "@tintelix/schema/format";
import { dbPerServiceModel } from "./model";

const run = (extra: Record<string, number> = {}) => dbPerServiceModel.run({ ...dbPerServiceModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("database per service model", () => {
  it("a rename in the shared database stops 900 of 1,200 orders an hour from shipping during a 45-minute fix", () => {
    expect(run({ mode: 1 }).failedShipments).toBe(900);
    expect(run({ mode: 1 }).failPct).toBe(100);
    expect(run({ mode: 1, fixMin: 10 }).failedShipments).toBe(200);
    expect(run({ mode: 1, ordersPerHour: 3000 }).failedShipments).toBe(2250);
  });

  it("nothing fails while the database is shared but untouched, or once each service owns its data", () => {
    for (const mode of [0, 2, 3, 4]) {
      expect(run({ mode }).failedShipments, `mode ${mode}`).toBe(0);
      expect(run({ mode }).failPct, `mode ${mode}`).toBe(0);
    }
  });

  it("a join in the shared database takes 8 ms; asking both services takes 30 ms at once, 50 ms one after the other", () => {
    expect(show({}, "joinMs")).toBe("8 ms");
    expect([show({}, "ordersMs"), show({}, "shippingMs")]).toEqual(["20 ms", "30 ms"]);
    expect(show({}, "composeMs")).toBe("30 ms");
    expect(show({}, "composeSerialMs")).toBe("50 ms");
  });

  it("Shipping's copy of an address lags by the event delay", () => {
    expect(show({}, "eventLagMs")).toBe("300 ms");
    expect(show({ eventLagMs: 2000 }, "eventLagMs")).toBe("2000 ms");
  });

  it("tells the widget what to show in each mode", () => {
    expect([0, 1, 2, 3, 4, 5].map((mode) => run({ mode }).schemaStage)).toEqual([0, 1, 2, 3, 4, 2]);
  });

  it("counts whole orders: 100 an hour for 5 minutes leaves 8 stuck, 1,300 for 5 leaves 108", () => {
    expect(run({ mode: 1, ordersPerHour: 100, fixMin: 5 }).failedShipments).toBe(8);
    expect(run({ mode: 1, ordersPerHour: 1300, fixMin: 5 }).failedShipments).toBe(108);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ mode: 1, fixMin: -10 }).failedShipments).toBe(0);
    expect(run({ mode: 1, ordersPerHour: Number.NaN }).failedShipments).toBe(900);
    expect(run({ mode: 1, fixMin: 99_999 }).failedShipments).toBe(1200 * 24);
    expect(run({ eventLagMs: -5 }).eventLagMs).toBe(0);
    expect(run({ mode: 7 }).mode).toBe(5);
  });
});
