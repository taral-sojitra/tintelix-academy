import type { Lesson } from "@tintelix/schema";
import { sagaCheatsheet } from "./cheatsheet";
import { sagaModel } from "./model";
import { sagaScene } from "./scene";
import { sagaSteps } from "./steps";

export const sagaLesson: Lesson = {
  id: "ms-saga",
  home: "microservices",
  slug: "saga",
  topic: "Saga pattern",
  title: "Undo it step by step",
  promise: "Leave no order half done when a later step fails: undo the earlier steps, choose who runs the undo, and handle an undo that fails too.",
  minutes: 8,
  level: 2,
  scene: sagaScene,
  model: sagaModel,
  controls: {
    shipFailPct: {
      label: "Shipping fails",
      min: 0.5,
      max: 10,
      step: 0.5,
      unit: "%",
      readout: "**{failedPerDay}** orders a day fail at Shipping.",
    },
    outageMin: {
      label: "Provider outage (min)",
      min: 5,
      max: 120,
      step: 5,
      readout: "Refunds hit: **{refundsHit}**; left for a person: **{parkedRefunds}**.",
    },
  },
  steps: sagaSteps,
  components: ["app-server", "database", "message-broker"],
  buildsOn: ["ms-database-per-service", "ms-event-driven", "distributed-transactions"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: sagaCheatsheet,
};
