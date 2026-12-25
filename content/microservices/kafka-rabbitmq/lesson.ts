import type { Lesson } from "@tintelix/schema";
import { kafkaRabbitCheatsheet } from "./cheatsheet";
import { kafkaRabbitModel } from "./model";
import { kafkaRabbitScene } from "./scene";
import { kafkaRabbitSteps } from "./steps";

export const kafkaRabbitLesson: Lesson = {
  id: "ms-kafka-rabbitmq",
  home: "microservices",
  slug: "kafka-rabbitmq",
  topic: "Kafka and RabbitMQ",
  title: "Delete when done, or keep the log?",
  promise: "Send the same events through RabbitMQ, which deletes each one once it's read, and Kafka, which keeps a log every reader can replay.",
  minutes: 7,
  level: 2,
  scene: kafkaRabbitScene,
  model: kafkaRabbitModel,
  controls: {
    retentionDays: {
      label: "Days kept",
      min: 1,
      max: 30,
      step: 1,
      readout: "Kafka keeps **{storedMsgs}** messages; a new reader replays them in **{replaySec}**.",
    },
    consumers: {
      label: "Consumers in the group",
      min: 1,
      max: 12,
      step: 1,
      readout: "Busy: **{activeConsumers}**; idle: **{idleConsumers}**; the group can read up to **{groupRate}** a minute.",
    },
    partitions: {
      label: "Partitions",
      min: 1,
      max: 12,
      step: 1,
      readout: "Busy: **{activeConsumers}**; idle: **{idleConsumers}**; the group can read up to **{groupRate}** a minute.",
    },
  },
  steps: kafkaRabbitSteps,
  components: ["app-server", "message-broker"],
  buildsOn: ["message-queues"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: kafkaRabbitCheatsheet,
};
