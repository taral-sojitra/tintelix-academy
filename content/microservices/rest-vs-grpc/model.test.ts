import { encodeMessage, grpcFrame, hex } from "@tintelix/api";
import { formatOutput } from "@tintelix/schema/format";
import { RESERVE_FIELDS, RESERVE_JSON, restGrpcModel } from "./model";

const run = (extra: Record<string, number> = {}) => restGrpcModel.run({ ...restGrpcModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);
const shares = (extra: Record<string, number>) => [1, 2, 3].map((n) => show(extra, `share${n}Pct`));

describe("REST vs gRPC model", () => {
  it("the reserve call is 47 bytes of JSON and 16 bytes of protobuf, framed as gRPC sends it", () => {
    expect(RESERVE_JSON).toBe('{"orderId":7001,"sku":"TSH-RED-M","quantity":2}');
    expect([run().jsonBytes, run().protoBytes]).toEqual([47, 16]);
    expect(hex(grpcFrame(encodeMessage(RESERVE_FIELDS)))).toBe("00 00 00 00 10 08 d9 36 12 09 54 53 48 2d 52 45 44 2d 4d 18 02");
  });

  it("500 calls a second at 40 ms keep 20 HTTP/1.1 connections busy, but fit on one HTTP/2 connection", () => {
    expect([run().callMs, run().inFlight, run().h1Conns, run().h2Conns]).toEqual([40, 20, 20, 1]);
    expect([run({ callRate: 2000 }).h1Conns, run({ callRate: 2000 }).h2Conns]).toEqual([80, 1]);
    expect(run({ callRate: 100 }).h1Conns).toBe(4);
    expect(show({}, "callRate")).toBe("500");
  });

  it("with 20 HTTP/1.1 connections handed out in turn, the three Stock instances share 35%, 35% and 30%", () => {
    expect(shares({ mode: 0 })).toEqual(["35%", "35%", "30%"]);
  });

  it("with one gRPC connection per Orders instance, a layer 4 balancer leaves instances idle", () => {
    expect(shares({ mode: 3 })).toEqual(["100%", "0%", "0%"]);
    expect([run({ mode: 3 }).idleInstances, run({ mode: 3 }).busiestPct]).toEqual([2, 100]);
    expect(shares({ mode: 3, ordersInstances: 2 })).toEqual(["50%", "50%", "0%"]);
    expect(shares({ mode: 3, ordersInstances: 4 })).toEqual(["50%", "25%", "25%"]);
    expect(shares({ mode: 1 })).toEqual(["100%", "0%", "0%"]);
  });

  it("balancing each call spreads them evenly, whatever the connections", () => {
    expect(shares({ mode: 4 })).toEqual(["33%", "33%", "33%"]);
    expect([run({ mode: 4 }).idleInstances, run({ mode: 4 }).perCall]).toEqual([0, 1]);
  });

  it("a 300 ms deadline leaves Stock 250 ms; a REST call to an 800 ms Stock wastes 550 ms after the gateway gave up, gRPC none", () => {
    const d = run({ mode: 2 });
    expect([d.deadlineMs, d.stockBudgetMs, d.restWastedMs, d.grpcWastedMs]).toEqual([300, 250, 550, 0]);
    expect(run({ slowMs: 200 }).restWastedMs).toBe(0);
    expect(run({ slowMs: 2000 }).restWastedMs).toBe(1750);
    expect([run({ mode: 2 }).deadlinePct, run({ mode: 1 }).deadlinePct, run({ mode: 2, slowMs: 200 }).deadlinePct]).toEqual([100, 0, 0]);
  });

  it("tells the widget and the balancer what to show in each mode", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).wireStage)).toEqual([0, 1, 2, 3, 4]);
    expect([0, 1, 2, 3].map((mode) => run({ mode }).perCall)).toEqual([0, 0, 0, 0]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ callRate: -5 }).h1Conns).toBeGreaterThanOrEqual(1);
    expect(run({ ordersInstances: 0, mode: 3 }).busiestPct).toBe(100);
    expect(run({ ordersInstances: Number.NaN, mode: 3 }).idleInstances).toBe(2);
    expect(run({ slowMs: Number.NaN }).restWastedMs).toBe(550);
    expect(run({ mode: 9 }).mode).toBe(4);
  });
});
