import type { Lesson } from "@tintelix/schema";
import { syncAsyncCheatsheet } from "./cheatsheet";
import { syncAsyncModel } from "./model";
import { syncAsyncScene } from "./scene";
import { syncAsyncSteps } from "./steps";

export const syncVsAsyncLesson: Lesson = {
  id: "ms-sync-vs-async",
  home: "microservices",
  slug: "sync-vs-async",
  topic: "Sync vs async communication",
  title: "Wait for the reply, or move on?",
  promise: "Watch a slow email service break checkout while every call waits for the next, then publish an event and let email catch up later.",
  minutes: 7,
  level: 1,
  scene: syncAsyncScene,
  model: syncAsyncModel,
  controls: {
    emailMs: {
      label: "Email takes",
      min: 50,
      max: 5000,
      step: 50,
      unit: "ms",
      readout: "Checkout takes **{checkoutMs}**; **{timeoutPct}** of checkouts time out.",
    },
    downMin: {
      label: "Email down for",
      min: 1,
      max: 60,
      step: 1,
      unit: "min",
      readout: "**{backlog}** messages wait; Email catches up **{catchUpMin}** min after it's back.",
    },
  },
  steps: syncAsyncSteps,
  components: ["users", "app-server"],
  buildsOn: ["monolith-vs-microservices", "message-queues"],
  questions: [],
  cheatsheetInputs: { mode: 3 },
  cheatsheet: syncAsyncCheatsheet,
};
