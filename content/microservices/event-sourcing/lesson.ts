import type { Lesson } from "@tintelix/schema";
import { eventSourcingCheatsheet } from "./cheatsheet";
import { eventSourcingModel } from "./model";
import { eventSourcingScene } from "./scene";
import { eventSourcingSteps } from "./steps";

export const eventSourcingLesson: Lesson = {
  id: "ms-event-sourcing",
  home: "microservices",
  slug: "event-sourcing",
  topic: "Event sourcing",
  title: "Keep every change, not the total",
  promise: "Store an account as its deposits and withdrawals, rebuild the balance by replaying them, speed that up with snapshots, and fix mistakes without editing history.",
  minutes: 8,
  level: 3,
  scene: eventSourcingScene,
  model: eventSourcingModel,
  controls: {
    eventCount: {
      label: "Events on the account",
      min: 1000,
      max: 50000,
      step: 1000,
      readout: "Each load replays them all: **{loadMs}**.",
    },
    snapshotEvery: {
      label: "Snapshot every (events)",
      min: 100,
      max: 5000,
      step: 100,
      readout: "Each load: **{snapLoadMs}**, was {loadMs}.",
    },
  },
  steps: eventSourcingSteps,
  components: ["app-server", "database"],
  buildsOn: ["ms-cqrs"],
  questions: [],
  cheatsheetInputs: { mode: 3 },
  cheatsheet: eventSourcingCheatsheet,
};
