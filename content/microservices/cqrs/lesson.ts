import type { Lesson } from "@tintelix/schema";
import { cqrsCheatsheet } from "./cheatsheet";
import { cqrsModel } from "./model";
import { cqrsScene } from "./scene";
import { cqrsSteps } from "./steps";

export const cqrsLesson: Lesson = {
  id: "ms-cqrs",
  home: "microservices",
  slug: "cqrs",
  topic: "CQRS",
  title: "One model to write, another to read",
  promise: "Split the model that takes orders from the ones that show them, fill read models from events, and handle the moment they run behind.",
  minutes: 8,
  level: 2,
  scene: cqrsScene,
  model: cqrsModel,
  controls: {
    viewsPerMin: {
      label: "Page views a minute",
      min: 1000,
      max: 20000,
      step: 1000,
      readout: "**{joinSec}** of join work a minute; **{readSec}** from a read model.",
    },
    lagMs: {
      label: "Read model lag",
      min: 50,
      max: 2000,
      step: 50,
      unit: "ms",
      readout: "**{missingPct}** of shoppers miss their new order.",
    },
  },
  steps: cqrsSteps,
  components: ["app-server", "database", "message-broker"],
  buildsOn: ["ms-event-driven"],
  questions: [],
  cheatsheetInputs: { mode: 3 },
  cheatsheet: cqrsCheatsheet,
};
