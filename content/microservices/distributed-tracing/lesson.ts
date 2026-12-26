import type { Lesson } from "@tintelix/schema";
import { tracingCheatsheet } from "./cheatsheet";
import { tracingModel } from "./model";
import { tracingScene } from "./scene";
import { tracingSteps } from "./steps";

export const tracingLesson: Lesson = {
  id: "ms-distributed-tracing",
  home: "microservices",
  slug: "distributed-tracing",
  topic: "Distributed tracing",
  title: "Which hop made it slow?",
  promise: "Draw one slow checkout as a waterfall of spans, pass the trace along in a header, read the waterfall for fixes, and keep the traces that matter.",
  minutes: 8,
  level: 2,
  scene: tracingScene,
  model: tracingModel,
  controls: {
    fraudMs: {
      label: "Fraud check takes",
      min: 100,
      max: 2000,
      step: 50,
      unit: "ms",
      readout: "The whole checkout: **{totalMs}**.",
    },
    samplePct: {
      label: "Sample",
      min: 1,
      max: 20,
      step: 1,
      unit: "%",
      readout: "Slow traces kept: **{headSlowKept}** by head sampling, **{tailSlowKept}** by tail.",
    },
  },
  steps: tracingSteps,
  components: ["app-server"],
  buildsOn: ["ms-logging-monitoring"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: tracingCheatsheet,
};
