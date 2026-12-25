import type { Lesson } from "@tintelix/schema";
import { dbPerServiceCheatsheet } from "./cheatsheet";
import { dbPerServiceModel } from "./model";
import { dbPerServiceScene } from "./scene";
import { dbPerServiceSteps } from "./steps";

export const databasePerServiceLesson: Lesson = {
  id: "ms-database-per-service",
  home: "microservices",
  slug: "database-per-service",
  topic: "Database per service",
  title: "Hands off my tables",
  promise: "Watch a column rename in a shared database break another team's service, then give each service its own data and see what that costs.",
  minutes: 7,
  level: 1,
  scene: dbPerServiceScene,
  model: dbPerServiceModel,
  controls: {
    fixMin: {
      label: "Time to notice and fix",
      min: 5,
      max: 240,
      step: 5,
      unit: "min",
      readout: "**{failedShipments}** orders stuck, at {ordersPerHour} an hour.",
    },
    ordersPerHour: {
      label: "Orders an hour",
      min: 100,
      max: 5000,
      step: 100,
      unit: "an hour",
      readout: "**{failedShipments}** orders stuck in {fixMin} minutes.",
    },
    eventLagMs: {
      label: "Event delay",
      min: 50,
      max: 5000,
      step: 50,
      unit: "ms",
      readout: "Shipping's copy is **{eventLagMs}** behind Orders.",
    },
  },
  steps: dbPerServiceSteps,
  components: ["app-server", "database"],
  buildsOn: ["ms-service-boundaries", "sql-vs-nosql"],
  questions: [],
  cheatsheetInputs: { mode: 1 },
  cheatsheet: dbPerServiceCheatsheet,
};
