import type { Lesson } from "@tintelix/schema";
import { eventDrivenCheatsheet } from "./cheatsheet";
import { eventDrivenModel } from "./model";
import { eventDrivenScene } from "./scene";
import { eventDrivenSteps } from "./steps";

export const eventDrivenLesson: Lesson = {
  id: "ms-event-driven",
  home: "microservices",
  slug: "event-driven",
  topic: "Event-driven architecture",
  title: "Say it once, let others react",
  promise: "Replace Orders calling four services with one published event, add a subscriber without touching Orders, then deal with what events bring.",
  minutes: 8,
  level: 2,
  scene: eventDrivenScene,
  model: eventDrivenModel,
  controls: {
    dupPct: {
      label: "Delivered twice",
      min: 0.1,
      max: 5,
      step: 0.1,
      unit: "%",
      readout: "**{dupActed}** duplicate receipts a day.",
    },
  },
  steps: eventDrivenSteps,
  components: ["app-server", "message-broker"],
  buildsOn: ["ms-sync-vs-async", "ms-kafka-rabbitmq"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: eventDrivenCheatsheet,
};
