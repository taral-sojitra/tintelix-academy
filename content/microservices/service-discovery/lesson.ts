import type { Lesson } from "@tintelix/schema";
import { discoveryCheatsheet } from "./cheatsheet";
import { discoveryModel } from "./model";
import { discoveryScene } from "./scene";
import { discoverySteps } from "./steps";

export const serviceDiscoveryLesson: Lesson = {
  id: "ms-service-discovery",
  home: "microservices",
  slug: "service-discovery",
  topic: "Service discovery",
  title: "Where is Payments right now?",
  promise: "Watch a deploy give Payments new addresses that Orders doesn't know, then let instances register themselves and callers look them up.",
  minutes: 7,
  level: 1,
  scene: discoveryScene,
  model: discoveryModel,
  controls: {
    ttlSec: {
      label: "Heartbeat timeout",
      min: 3,
      max: 60,
      step: 1,
      unit: "s",
      readout: "A crash goes unnoticed for up to **{windowSec}**: **{crashFailed}** failed calls.",
    },
    cacheSec: {
      label: "Orders' cache",
      min: 1,
      max: 60,
      step: 1,
      unit: "s",
      readout: "**{crashFailed}** failed calls; registry lookups a second: **{lookupRate}**.",
    },
  },
  steps: discoverySteps,
  components: ["app-server", "service-registry"],
  buildsOn: ["health-checks"],
  questions: [],
  cheatsheetInputs: { mode: 2 },
  cheatsheet: discoveryCheatsheet,
};
