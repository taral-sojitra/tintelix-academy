import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));

/**
 * Kafka and RabbitMQ: Orders publishes to RabbitMQ (steps 1–2), then to Kafka in the same place (from step 3);
 * Email and Loyalty read, Analytics joins at step 2. Below, what the broker keeps and where each reader is.
 */
export const kafkaRabbitScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 18, w: 984, h: 440 },
  nodes: {
    orders: { x: 16, y: 110, w: 210, h: 70, kind: "app", label: "Orders", sub: "publishes OrderPlaced" },
    rabbit: { x: 280, y: 74, w: 260, h: 92, kind: "services", label: "RabbitMQ", sub: "exchange, a queue per reader" },
    kafka: { x: 280, y: 74, w: 260, h: 92, kind: "services", label: "Kafka", sub: "topic orders, a log", hidden: true },
    email: { x: 700, y: 24, w: 280, h: 58, kind: "app", label: "Email", sub: "sends receipts" },
    loyalty: { x: 700, y: 100, w: 280, h: 58, kind: "app", label: "Loyalty", sub: "adds points" },
    analytics: { x: 700, y: 176, w: 280, h: 58, kind: "app", label: "Analytics", sub: "a report of recent orders", hidden: true },
    inside: { x: 16, y: 258, w: 968, h: 196, kind: "curve", label: "Inside the broker", sub: "what's kept, and who reads where" },
  },
  wires: {
    o_b: { from: [226, 145], to: [280, 120], straight: true },
    b_em: { from: [540, 104], to: [700, 53] },
    b_lo: { from: [540, 120], to: [700, 129] },
    b_an: { from: [540, 136], to: [700, 205] },
  },
  board: {
    legend: [["violet", "event"], ["green", "ack"], ["amber", "replay"]],
    flows: {
      pub: { from: "orders", path: [{ wire: "o_b", dir: 1, at: "rabbit" }], color: "violet", float: { at: "rabbit", text: "order.placed", color: "violet", chance: 0.4 } },
      r_em: { from: "rabbit", path: [{ wire: "b_em", dir: 1, at: "email" }], color: "violet", back: "green" },
      r_lo: { from: "rabbit", path: [{ wire: "b_lo", dir: 1, at: "loyalty" }], color: "violet", back: "green" },
      r_an: { from: "rabbit", path: [{ wire: "b_an", dir: 1, at: "analytics" }], color: "violet", back: "green" },
      kpub: { from: "orders", path: [{ wire: "o_b", dir: 1, at: "kafka" }], color: "violet", float: { at: "kafka", text: "append", color: "violet", chance: 0.4 } },
      k_em: { from: "kafka", path: [{ wire: "b_em", dir: 1, at: "email" }], color: "violet", back: "green" },
      k_lo: { from: "kafka", path: [{ wire: "b_lo", dir: 1, at: "loyalty" }], color: "violet", back: "green" },
      k_an: { from: "kafka", path: [{ wire: "b_an", dir: 1, at: "analytics" }], color: "violet", back: "green" },
      k_replay: { from: "kafka", path: [{ wire: "b_an", dir: 1, at: "analytics" }], color: "amber", back: "green", small: true, float: { at: "analytics", text: "from the oldest kept", color: "amber", chance: 0.2 } },
    },
    modes: [
      {
        flows: one(["pub", "r_em", "r_lo"]),
        rate: 3,
        tiles: [
          { id: "a", label: "Kept after reading", icon: "db", hue: "green", value: "{rabbitStored}", note: "deleted on ack" },
          { id: "b", label: "Queues", icon: "list", hue: "violet", value: "{rabbitQueues}", note: "one per reader" },
          { id: "c", label: "Routing", icon: "shuffle", hue: "cyan", value: "order.placed", note: "exchange to queues" },
        ],
      },
      {
        flows: one(["pub", "r_em", "r_lo", "r_an"]),
        rate: 3,
        tiles: [
          { id: "a", label: "Analytics can read", icon: "alert", hue: "amber", value: "From now on", note: "older orders are gone", mood: "bad" },
          { id: "b", label: "Queues", icon: "list", hue: "violet", value: "{rabbitQueues}", note: "Analytics' starts empty" },
          { id: "c", label: "Redo yesterday", icon: "replay", hue: "cyan", value: "Not possible", note: "acked means deleted" },
        ],
      },
      {
        flows: [{ flow: "kpub", weight: 1 }, { flow: "k_em", weight: 1 }, { flow: "k_lo", weight: 1.5 }],
        rate: 3,
        tiles: [
          { id: "a", label: "Kept", icon: "db", hue: "violet", value: "{storedMsgs}", note: "{retentionDays}-day retention" },
          { id: "b", label: "Loyalty is behind by", icon: "hourglass", hue: "amber", value: "{loyaltyLag}", note: "down {loyaltyDownMin} min, just restarted" },
          { id: "c", label: "Reading", icon: "checkCircle", hue: "green", value: "Deletes nothing", note: "each reader has an offset" },
        ],
      },
      {
        flows: [{ flow: "kpub", weight: 1 }, { flow: "k_em", weight: 1 }, { flow: "k_lo", weight: 1 }, { flow: "k_replay", weight: 5 }],
        rate: 4,
        tiles: [
          { id: "a", label: "Replaying", icon: "replay", hue: "amber", value: "{storedMsgs}", note: "from the oldest kept offset" },
          { id: "b", label: "Takes", icon: "timer", hue: "cyan", value: "{replaySec}", note: "at Analytics' {readRate} a minute" },
          { id: "c", label: "Email and Loyalty", icon: "checkCircle", hue: "green", value: "Unaffected", note: "their own offsets" },
        ],
      },
      {
        flows: one(["kpub", "k_em", "k_lo", "k_an"]),
        rate: 3,
        tiles: [
          { id: "a", label: "Consumers busy", icon: "server", hue: "cyan", value: "{activeConsumers} of {consumers}", note: "partitions: {partitions}" },
          { id: "b", label: "Idle consumers", icon: "pause", hue: "amber", value: "{idleConsumers}", note: "one per partition at most", moodIf: { output: "idleConsumers", above: 0.5, mood: "bad" } },
          { id: "c", label: "Group can read", icon: "activity", hue: "violet", value: "{groupRate}", note: "messages a minute at most" },
        ],
      },
    ],
    widgets: { inside: [{ kind: "custom", name: "log" }] },
  },
};
