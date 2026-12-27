import type { Question } from "@tintelix/schema";

export const kubernetesQuestions: Question[] = [
  {
    id: "k8s-node-dies",
    lesson: "ms-kubernetes",
    step: "self-healing",
    level: 2,
    type: "choice",
    prompt: "node-3 dies at 03:00 with one Orders pod on it. With default settings, about how long until Kubernetes moves that pod to another node?",
    options: ["About 6 minutes: 50 s to NotReady, then 5 min", "About 5 seconds, as for a deleted pod", "Never: the on-call person has to move it"],
    answer: 0,
    why: "A deleted pod is replaced in seconds, but a node first has to miss heartbeats for 50 s, and its pods are moved after another 5 minutes. Orders' other replicas keep it up meanwhile; with only one, it's down.",
  },
  {
    id: "k8s-readiness",
    lesson: "ms-kubernetes",
    step: "service",
    level: 2,
    type: "choice",
    prompt: "A new Orders pod has started but is still loading its cache. What keeps the Service from sending it calls?",
    options: ["Its readiness probe, which hasn't passed yet", "Its liveness probe, which restarts the container", "The scheduler, which hasn't placed it on a node"],
    answer: 0,
    why: "A pod gets calls only once its readiness probe passes, and stops getting them while it fails. A failing liveness probe gets the container restarted instead.",
  },
  {
    id: "k8s-rolling-update",
    lesson: "ms-kubernetes",
    step: "rolling-update",
    level: 2,
    type: "tradeoff",
    prompt: "Orders runs 3 replicas and needs all 3 at busy times; the cluster has room for one extra pod. Moving to a new image, how many pods should the rolling update allow to be unavailable?",
    options: [
      { text: "None, starting one new pod before each old one stops", why: "Ready pods never drop below 3, and the rollout takes about a minute." },
      { text: "One, so an old pod stops before its new one is ready", why: "A little faster, but Orders runs on 2 of 3 pods during the rollout, which a busy hour may not survive." },
      { text: "All three, replacing them in one go", why: "Ready pods drop to none until the new ones pass their probes: a gap after all." },
    ],
    answer: 0,
  },
];
