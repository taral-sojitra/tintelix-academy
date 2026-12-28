import type { Lesson } from "@tintelix/schema";
import { dockerCheatsheet } from "./cheatsheet";
import { dockerModel } from "./model";
import { dockerScene } from "./scene";
import { dockerSteps } from "./steps";

export const dockerLesson: Lesson = {
  id: "ms-docker",
  home: "microservices",
  slug: "docker",
  topic: "Docker",
  title: "Same box on a laptop and in production",
  promise: "End 'it worked on my laptop': pack Orders into an image built in layers, order them so rebuilds are quick, and run it as a container with a memory limit.",
  minutes: 8,
  level: 2,
  scene: dockerScene,
  model: dockerModel,
  controls: {
    buildsPerDay: {
      label: "Builds a day",
      min: 5,
      max: 200,
      step: 5,
      readout: "**{goodDailySec}** of rebuilding a day, against {badDailySec} with the code copied first.",
    },
    memLimitMb: {
      label: "Memory limit",
      min: 128,
      max: 1024,
      step: 64,
      unit: "MB",
      readout: "OOM kills an hour: **{oomKillsPerHour}**; **{perHost}** fit on a host with {hostGb} GB.",
    },
  },
  steps: dockerSteps,
  components: ["app-server"],
  buildsOn: ["linux-processes"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: dockerCheatsheet,
};
