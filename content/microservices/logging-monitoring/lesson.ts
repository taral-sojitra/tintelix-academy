import type { Lesson } from "@tintelix/schema";
import { loggingCheatsheet } from "./cheatsheet";
import { loggingModel } from "./model";
import { loggingScene } from "./scene";
import { loggingSteps } from "./steps";

export const loggingLesson: Lesson = {
  id: "ms-logging-monitoring",
  home: "microservices",
  slug: "logging-monitoring",
  topic: "Logging and monitoring",
  title: "What happened, and is it bad?",
  promise: "Gather every service's logs in one place, tie them together with a request id, count rate, errors and duration, and alert on what users feel without paging on noise.",
  minutes: 8,
  level: 2,
  scene: loggingScene,
  model: loggingModel,
  controls: {
    linesPerRequest: {
      label: "Lines per request, per service",
      min: 1,
      max: 40,
      step: 1,
      readout: "**{gbPerDay} GB** of logs a day.",
    },
    forMin: {
      label: "Alert after (min)",
      min: 1,
      max: 8,
      step: 1,
      readout: "False pages: **{falsePages}**; the incident pages after **{detectSec}**.",
    },
  },
  steps: loggingSteps,
  components: ["app-server", "database"],
  buildsOn: ["monolith-vs-microservices"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: loggingCheatsheet,
};
