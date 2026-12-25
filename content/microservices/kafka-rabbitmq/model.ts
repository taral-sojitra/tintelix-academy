import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Loyalty was down this many minutes and has just restarted. */
const LOYALTY_DOWN_MIN = 3;
/** One consumer (Analytics, or one in a group) processes this many messages a minute: its own pace, not Kafka's. */
const READ_RATE = 5000;
/** The topic has been running this many days, so offsets have grown that far whatever the retention. */
const TOPIC_DAYS = 90;

/**
 * Kafka and RabbitMQ. Orders publishes `ordersPerMin` OrderPlaced events a minute. RabbitMQ routes a copy into
 * each reader's queue and deletes it once that reader acknowledges it, so nothing is kept and a new reader starts
 * from now. Kafka appends each event to the topic's log and keeps it for `retentionDays`; each reader keeps its own
 * offset, a new one can replay from the oldest event still kept, and a group's `consumers` share the topic's `partitions`, one
 * consumer per partition at most. Offsets only grow: retention moves the oldest kept offset, never the
 * head, which counts every event written in `TOPIC_DAYS`. Modes: 0 RabbitMQ, 1 a new reader, 2 Kafka's log, 3 replay, 4 partitions.
 */
export const kafkaRabbitModel: Model = {
  defaults: { ordersPerMin: 40, retentionDays: 7, consumers: 3, partitions: 6, mode: 0 },
  run(i) {
    const ordersPerMin = clamp(fin(i.ordersPerMin, 40), 1, 100_000);
    const retentionDays = clamp(Math.round(fin(i.retentionDays, 7)), 1, 365);
    const consumers = clamp(Math.round(fin(i.consumers, 3)), 1, 100);
    const partitions = clamp(Math.round(fin(i.partitions, 6)), 1, 100);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const written = Math.round(ordersPerMin * 1440 * TOPIC_DAYS);
    const storedMsgs = Math.min(written, Math.round(ordersPerMin * 1440 * retentionDays));
    const headOffset = written - 1;
    const loyaltyLag = Math.round(ordersPerMin * LOYALTY_DOWN_MIN);
    const activeConsumers = Math.min(consumers, partitions);
    return {
      mode,
      logStage: mode,
      ordersPerMin,
      retentionDays,
      consumers,
      partitions,
      rabbitStored: 0,
      rabbitQueues: mode === 1 ? 3 : 2,
      storedMsgs,
      headOffset,
      oldestOffset: written - storedMsgs,
      loyaltyLag,
      loyaltyOffset: Math.max(0, headOffset - loyaltyLag),
      loyaltyDownMin: LOYALTY_DOWN_MIN,
      readRate: READ_RATE,
      replaySec: (storedMsgs / READ_RATE) * 60,
      activeConsumers,
      idleConsumers: consumers - activeConsumers,
      groupRate: activeConsumers * READ_RATE,
    };
  },
};
