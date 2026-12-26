import type { Lesson } from "@tintelix/schema";
import { meshCheatsheet } from "./cheatsheet";
import { meshModel } from "./model";
import { meshScene } from "./scene";
import { meshSteps } from "./steps";

export const meshLesson: Lesson = {
  id: "ms-service-mesh",
  home: "microservices",
  slug: "service-mesh",
  topic: "Service mesh",
  title: "Retries without touching the code",
  promise: "Take retries, timeouts, encryption and traffic splits out of every service and into a proxy beside it, then weigh what that proxy costs.",
  minutes: 9,
  level: 3,
  scene: meshScene,
  model: meshModel,
  controls: {
    badFailPct: {
      label: "Bad pod fails",
      min: 30,
      max: 100,
      step: 10,
      unit: "%",
      readout: "Calls failing: **{failOncePct}** without retries, **{failRetriedPct}** with two.",
    },
    canaryPct: {
      label: "Calls to v2",
      min: 0,
      max: 100,
      step: 5,
      unit: "%",
      readout: "**{canaryCalls}** calls a minute to v2; errors from its bug: **{canaryErrors}**.",
    },
  },
  steps: meshSteps,
  components: ["app-server", "load-balancer", "circuit-breaker"],
  buildsOn: ["retries-and-circuit-breakers", "ms-kubernetes"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: meshCheatsheet,
};
