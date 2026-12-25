import type { Lesson } from "@tintelix/schema";
import { restGrpcCheatsheet } from "./cheatsheet";
import { restGrpcModel } from "./model";
import { restGrpcScene } from "./scene";
import { restGrpcSteps } from "./steps";

export const restVsGrpcLesson: Lesson = {
  id: "ms-rest-vs-grpc",
  home: "microservices",
  slug: "rest-vs-grpc",
  topic: "REST vs gRPC",
  title: "Which wire between services?",
  promise: "Send the same call between two services as JSON over HTTP/1.1 and as Protocol Buffers over HTTP/2, then see deadlines and balancing change.",
  minutes: 7,
  level: 2,
  scene: restGrpcScene,
  model: restGrpcModel,
  controls: {
    callsPerSec: {
      label: "Calls a second",
      min: 100,
      max: 2000,
      step: 100,
      unit: "a second",
      readout: "**{h1Conns}** connections over HTTP/1.1; over HTTP/2, **{h2Conns}**.",
    },
    slowMs: {
      label: "Stock takes",
      min: 100,
      max: 2000,
      step: 50,
      unit: "ms",
      readout: "REST wastes **{restWastedMs}** of Stock's time; gRPC, **{grpcWastedMs}**.",
    },
    ordersInstances: {
      label: "Orders instances",
      min: 1,
      max: 6,
      step: 1,
      readout: "Busiest Stock instance: **{busiestPct}** of calls; idle: **{idleInstances}** of {stockInstances}.",
    },
  },
  steps: restGrpcSteps,
  components: ["app-server", "load-balancer"],
  buildsOn: ["api-rest", "api-grpc"],
  questions: [],
  cheatsheetInputs: { mode: 3 },
  cheatsheet: restGrpcCheatsheet,
};
