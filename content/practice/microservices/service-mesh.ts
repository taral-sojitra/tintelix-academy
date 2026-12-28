import type { Question } from "@tintelix/schema";

export const serviceMeshQuestions: Question[] = [
  {
    id: "mesh-only-orders",
    lesson: "ms-service-mesh",
    step: "mtls",
    level: 2,
    type: "choice",
    prompt: "Only Orders should be allowed to call Payments. In a service mesh, where is that enforced?",
    options: ["At Payments' proxy, using Orders' mesh identity", "In Payments' code, by checking the caller's IP", "At the gateway in front of the whole shop"],
    answer: 0,
    why: "With mutual TLS, both proxies show certificates, so Payments' proxy knows the caller really is Orders and refuses anyone else before Payments sees the call.",
  },
  {
    id: "mesh-canary-errors",
    lesson: "ms-service-mesh",
    step: "canary",
    level: 2,
    type: "number",
    prompt: "Stock gets 6,000 calls a minute. The mesh sends 10% of them to Stock v2, which fails 4% of its calls. How many errors a minute does v2 cause?",
    answer: 24,
    unit: "errors a minute",
    trap: 240,
    why: "10% of 6,000 is 600 calls to v2, and 4% of those fail: 24 a minute, against 240 if v2 had all the traffic. Roll back with one config change.",
    model: { inputs: { mode: 4, canaryPct: 10 }, output: "canaryErrors" },
  },
  {
    id: "mesh-worth-it",
    lesson: "ms-service-mesh",
    step: "cost",
    level: 2,
    type: "tradeoff",
    prompt: "A shop has 3 services, all in Go, and wants retries and timeouts done the same way everywhere. What should it use?",
    options: [
      { text: "A shared Go library for retries and timeouts", why: "One language and three services: little room to drift, and no proxy memory per pod or extra hops." },
      { text: "A full service mesh with a sidecar in every pod", why: "It works, but every pod pays for a proxy, every hop gains a little latency, and there's a mesh to run, for three services." },
      { text: "Each team writes its own retries in its own way", why: "That's where the lesson started: settings drift until one service retries five times with no backoff." },
    ],
    answer: 0,
  },
];
