import type { Lesson } from "@tintelix/schema";
import { kubernetesCheatsheet } from "./cheatsheet";
import { kubernetesModel } from "./model";
import { kubernetesScene } from "./scene";
import { kubernetesSteps } from "./steps";

export const kubernetesLesson: Lesson = {
  id: "ms-kubernetes",
  home: "microservices",
  slug: "kubernetes",
  topic: "Kubernetes",
  title: "Keep three running, whatever happens",
  promise: "Stop running containers by hand: declare how many Orders pods you want, watch Kubernetes replace them, reach them through one Service, and update them without a gap.",
  minutes: 9,
  level: 2,
  scene: kubernetesScene,
  model: kubernetesModel,
  controls: {
    replicas: {
      label: "Replicas",
      min: 1,
      max: 9,
      step: 1,
      readout: "Losing node-3: pods lost **{lostPods}**, capacity left **{capacityLeftPct}**.",
    },
    maxUnavailable: {
      label: "Max unavailable",
      min: 0,
      max: 2,
      step: 1,
      readout: "Ready pods never below **{minReady}**; the rollout takes about **{rolloutSec}**.",
    },
  },
  steps: kubernetesSteps,
  components: ["app-server", "load-balancer", "service-registry"],
  buildsOn: ["ms-service-discovery", "ms-docker", "linux-signals"],
  questions: [],
  cheatsheetInputs: { mode: 4 },
  cheatsheet: kubernetesCheatsheet,
};
