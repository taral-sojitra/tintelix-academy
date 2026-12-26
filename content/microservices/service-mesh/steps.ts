import type { Step } from "@tintelix/schema";

const PROXIES = ["opx", "ppx", "spx", "cp"];

export const meshSteps: Step[] = [
  {
    id: "in-the-code",
    tag: "problem",
    title: "Every service rebuilds the same plumbing",
    short: "In the code",
    text: [
      "Orders is written in Node.js, Payments in Java and Stock in Go. Each one implements retries, timeouts, TLS and metrics itself, with its own library and its own settings.",
      "Across **{services}** services that's **{placesInCode}** places to change for a new retry policy, in {languages} languages, and the settings quietly drift apart: one team retries five times with no backoff, another never times out.",
    ],
    note: { kind: "watch", text: "The same cross-cutting code, written again in every service, never stays the same." },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 0 },
    live: "LIVE · in the code",
  },
  {
    id: "sidecars",
    tag: "solution",
    title: "A proxy beside every service",
    short: "Sidecars",
    text: [
      "A **service mesh** puts a proxy, such as Envoy, in every pod beside the service: a **sidecar**. Orders sends plain HTTP to its own proxy on localhost; the proxies carry the call to Payments' proxy, which hands it to Payments.",
      "A **control plane**, such as Istio or Linkerd, pushes one config to every proxy: retries, timeouts, TLS and metrics. Places to change a retry policy: **{placesInMesh}**, and no service code changes.",
    ],
    changed: [{ kind: "add", label: "Sidecar proxies", value: "one per pod, configured centrally" }],
    scene: { add: PROXIES },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 1 },
    live: "LIVE · sidecars",
  },
  {
    id: "retries",
    tag: "technique",
    title: "Retries and ejection, in the proxy",
    short: "Retries",
    text: [
      "One of Stock's {stockPods} pods goes bad and fails **{badFailPct}** of its calls. Without retries, **{failOncePct}** of calls to Stock fail. Orders' proxy retries a failed call up to twice, on any Stock pod: failures drop to **{failRetriedPct}**, at the cost of **{extraCallsPct}** more calls to Stock.",
      "Retries add load to a service that's already struggling (System Design lesson 28), so the mesh caps them with a retry budget, and **outlier detection** ejects a pod after {ejectAfter} errors in a row, for {ejectSec}: the mesh's own circuit breaker.",
    ],
    controls: ["badFailPct"],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 2 },
    live: "LIVE · retries",
  },
  {
    id: "mtls",
    tag: "technique",
    title: "Encrypt, and check who's calling",
    short: "Mutual TLS",
    text: [
      "The proxies encrypt every call between services with **mutual TLS**: both sides show a certificate, so Payments' proxy knows the caller really is Orders. Each workload's identity, such as spiffe://shop/ns/prod/sa/orders, comes from the mesh, which renews the certificates every {certTtlSec}.",
      "With identities in place, a policy can say that only Orders may call Payments: a call from Stock is refused at Payments' proxy, before Payments sees it. None of this touches the services' code.",
    ],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 3 },
    live: "LIVE · mutual TLS",
  },
  {
    id: "canary",
    tag: "technique",
    title: "Send a few calls to the new version",
    short: "Canary",
    text: [
      "Stock v2 is ready. The mesh can split calls by weight, without touching the callers: **{canaryPct}** of calls to v2, the rest to v1. That's **{canaryCalls}** calls a minute.",
      "v2 has a bug that fails {canaryErrPct} of its calls: **{canaryErrors}** errors a minute, against {allErrors} if it had all the traffic. Watch v2's errors, raise its share step by step, and roll back with one config change.",
    ],
    controls: ["canaryPct"],
    scene: { add: ["stock2", "s2px"] },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 4 },
    live: "LIVE · canary",
  },
  {
    id: "cost",
    tag: "problem",
    title: "What the mesh costs",
    short: "Cost",
    text: [
      "Every pod now runs a proxy: **{sidecarMb} MB** each across {pods} pods is **{sidecarTotalMb} MB** of memory. Every hop passes through two proxies, about {hopAddedMs}, so a request that crosses {hops} services gains about **{requestAddedMs}**.",
      "And the mesh is one more system to run, upgrade and debug. With a handful of services, a shared library may be enough; newer sidecarless modes, such as Istio's ambient mode, cut the per-pod cost.",
    ],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 5 },
    live: "LIVE · the cost",
  },
  {
    id: "recap",
    tag: "recap",
    title: "Plumbing out of the code",
    short: "Recap",
    text: [
      "A service mesh moves retries, timeouts, mutual TLS, traffic splits and metrics out of every service and into a proxy beside it, configured in one place. Retries hide a bad pod and outlier detection ejects it; identities let you say who may call whom; canaries limit a bad release to a small share. The price is memory and a little latency per proxy, and one more system to run.",
    ],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 1 },
    live: "RECAP",
  },
];
