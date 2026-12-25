import { formatOutput } from "@tintelix/schema/format";
import { eventDrivenModel, FAT_EVENT, THIN_EVENT } from "./model";

const run = (extra: Record<string, number> = {}) => eventDrivenModel.run({ ...eventDrivenModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("event-driven model", () => {
  it("calling everyone, Orders knows 4 services; publishing one event, it knows none, and 5 services subscribe", () => {
    expect([run().syncKnows, run().eventKnows, run().subscribers, run().chainEvents]).toEqual([4, 0, 5, 3]);
  });

  it("a thin event is 54 bytes and makes 5 subscribers call back 200 times a minute; a fat one, carrying the customer too, is 151 bytes and needs no calls back", () => {
    expect(THIN_EVENT).toBe('{"type":"OrderPlaced","eventId":"9f3c","orderId":7001}');
    expect(FAT_EVENT).toBe('{"type":"OrderPlaced","eventId":"9f3c","orderId":7001,"customerId":501,"items":[{"sku":"TSH-RED-M","qty":2}],"total":2450,"address":"12 MG Road, Pune"}');
    expect([run().thinBytes, run().fatBytes, run().callbackRate]).toEqual([54, 151, 200]);
  });

  it("1% of 57,600 daily events delivered twice is 576 duplicate receipts; idempotent readers act on none", () => {
    expect([run().ordersPerDay, run({ mode: 4 }).dupPerDay, run({ mode: 4 }).dupActed]).toEqual([57_600, 576, 576]);
    expect([run({ dupPct: 5 }).dupPerDay, run({ dupPct: 0.1 }).dupPerDay]).toEqual([2880, 58]);
    expect([run({ mode: 5 }).dupActed, run({ mode: 5 }).dupPerDay]).toEqual([0, 576]);
    expect(show({ dupPct: 0.1 }, "dupPct")).toBe("0.1%");
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4, 5].map((mode) => run({ mode }).eventStage)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ dupPct: -1 }).dupPerDay).toBe(0);
    expect(run({ dupPct: 500 }).dupPerDay).toBe(57_600);
    expect(run({ ordersPerMin: Number.NaN }).callbackRate).toBe(200);
    expect(run({ mode: 9 }).mode).toBe(5);
  });
});
