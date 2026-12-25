import { formatOutput } from "@tintelix/schema/format";
import { kafkaRabbitModel } from "./model";

const run = (extra: Record<string, number> = {}) => kafkaRabbitModel.run({ ...kafkaRabbitModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("Kafka and RabbitMQ model", () => {
  it("RabbitMQ keeps nothing once a message is acknowledged; a queue per reader", () => {
    expect([run().rabbitStored, run({ mode: 0 }).rabbitQueues, run({ mode: 1 }).rabbitQueues]).toEqual([0, 2, 3]);
  });

  it("Kafka keeps 7 days of 40 orders a minute: 403,200 messages, head at offset 403,199, Loyalty 120 behind", () => {
    const d = run();
    expect([d.storedMsgs, d.headOffset, d.loyaltyLag, d.loyaltyOffset]).toEqual([403_200, 403_199, 120, 403_079]);
    expect(show({}, "storedMsgs")).toBe("403,200");
  });

  it("a new reader replays all of it in 81 minutes at 5,000 a minute", () => {
    expect(show({}, "replaySec")).toBe("81 min");
    expect([run({ retentionDays: 30 }).storedMsgs, show({ retentionDays: 30 }, "replaySec")]).toEqual([1_728_000, "6 h"]);
    expect(run({ retentionDays: 1 }).storedMsgs).toBe(57_600);
  });

  it("a group uses at most one consumer per partition; the rest sit idle and the rate stops growing", () => {
    const at = (consumers: number, partitions = 6) => {
      const d = run({ consumers, partitions });
      return [d.activeConsumers, d.idleConsumers, d.groupRate];
    };
    expect([at(3), at(6), at(12)]).toEqual([[3, 0, 15_000], [6, 0, 30_000], [6, 6, 30_000]]);
    expect(at(12, 1)).toEqual([1, 11, 5_000]);
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).logStage)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ consumers: 0 }).activeConsumers).toBe(1);
    expect(run({ partitions: Number.NaN }).activeConsumers).toBe(3);
    expect(Number.isFinite(run({ retentionDays: -4 }).replaySec)).toBe(true);
    expect(run({ ordersPerMin: Number.NaN }).storedMsgs).toBe(403_200);
    expect(run({ mode: 12 }).mode).toBe(4);
  });
});
