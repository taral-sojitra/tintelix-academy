import type { Lesson } from "@tintelix/schema";
import { boundariesCheatsheet } from "./cheatsheet";
import { boundariesModel } from "./model";
import { boundariesScene } from "./scene";
import { boundariesSteps } from "./steps";

export const serviceBoundariesLesson: Lesson = {
  id: "ms-service-boundaries",
  home: "microservices",
  slug: "service-boundaries",
  topic: "Service boundaries (DDD)",
  title: "Where to draw the lines",
  promise: "Split the shop by layer and every change crosses every service; split it by what the business does and most changes stay in one box.",
  minutes: 7,
  level: 1,
  scene: boundariesScene,
  model: boundariesModel,
  controls: {
    cartItems: {
      label: "Items in the cart",
      min: 1,
      max: 10,
      step: 1,
      unit: "items",
      readout: "Split by layer, a checkout makes **{layerCalls}** network calls; split by capability, **{capCalls}**.",
    },
    crossPct: {
      label: "Changes that cross a line",
      min: 0,
      max: 80,
      step: 5,
      unit: "%",
      readout: "**{capCoordinated}** of {changesPerWeek} changes need two teams; **{capDeploys}** deploys a week.",
    },
  },
  steps: boundariesSteps,
  components: ["users", "app-server"],
  buildsOn: ["monolith-vs-microservices"],
  questions: [],
  cheatsheetInputs: { mode: 1 },
  cheatsheet: boundariesCheatsheet,
};
