import type { Lesson } from "@tintelix/schema";

export const kafkaRabbitCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "RabbitMQ",
    text: ["Routes each message through an exchange into queues, one per reader, and deletes it on acknowledgement (kept after reading: {rabbitStored}). Good for work queues, routing rules and per-message retries."],
  },
  {
    heading: "Kafka",
    text: ["Appends events to a topic's log and keeps them for the retention time: {storedMsgs} messages for {retentionDays} days in the example. Each reader keeps an offset, so new readers can replay and old ones can rewind."],
  },
  {
    heading: "Partitions",
    text: ["A topic's partitions cap a group's parallelism: {partitions} partitions keep at most that many consumers busy (idle in the example: {idleConsumers} of {consumers}). Order holds within a partition, so key events by the thing they're about."],
  },
];
