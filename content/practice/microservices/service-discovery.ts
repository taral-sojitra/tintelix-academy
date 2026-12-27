import type { Question } from "@tintelix/schema";

export const serviceDiscoveryQuestions: Question[] = [
  {
    id: "sd-instance-life",
    lesson: "ms-service-discovery",
    step: "registry",
    level: 1,
    type: "order",
    prompt: "Put a Payments instance's life in the registry in order.",
    items: ["It starts and registers its name, address and port", "It sends a heartbeat every few seconds", "Orders looks up Payments and caches the list", "It stops cleanly and deregisters"],
    why: "Instances register themselves, prove they're alive with heartbeats, and say goodbye when they stop. Callers read the live list instead of an address written in a file.",
  },
  {
    id: "sd-crash-failures",
    lesson: "ms-service-discovery",
    step: "crash",
    level: 2,
    type: "number",
    prompt: "Orders makes 30 payment calls a second, spread over 3 Payments instances. One crashes. The registry drops it after 20 s of missed heartbeats, and Orders' cached list can be another 30 s old. Up to how many calls fail?",
    answer: 500,
    unit: "calls",
    trap: 1500,
    why: "The dead instance can stay in Orders' list for 20 + 30 = 50 s, and gets a third of the calls: 30 × 50 ÷ 3 = 500. A retry on another instance hides most of them.",
    model: { inputs: { mode: 2, callRate: 30, ttlSec: 20, cacheSec: 30 }, output: "crashFailed" },
  },
  {
    id: "sd-server-side",
    lesson: "ms-service-discovery",
    step: "server-side",
    level: 2,
    type: "choice",
    prompt: "With server-side discovery in Kubernetes, what does Orders call to reach Payments?",
    options: ["One stable name; the platform picks an instance", "The registry first, then an address it chooses", "A list of addresses kept in its own config file"],
    answer: 0,
    why: "Orders calls payments.shop.svc.cluster.local and the platform sends each new connection to a healthy instance. Looking up the list itself is client-side discovery.",
  },
];
