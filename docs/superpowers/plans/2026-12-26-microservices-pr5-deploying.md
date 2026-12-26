# Microservices PR 5: Deploying (lessons 15, 16 and 17) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lessons 15 (Docker), 16 (Kubernetes) and 17 (Service mesh) play end to end and the components catalogue
gains a circuit breaker; /microservices shows 17 of 19 open (lesson 14, Resilience, is System Design's shared lesson).

**Architecture:** three board lessons like PRs 1–4, three custom widgets (`image`, `cluster`, `mesh`) in
`packages/stage/src/board/ms-widgets.ts`, one component JSON.

**Tech Stack:** TypeScript, Zod checks, Vitest (+ jsdom), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`; id, slug, topic, title and buildsOn equal the subject entry (`x:` ids drop the prefix).
- Every number on screen that depends on an input comes from the model; widgets read outputs, never their own
  arithmetic; example data (versions, PIDs, sizes) are model outputs too; no counted number typed into a tile.
- Durations end in `Sec` or `Ms`; never `…PerSec`; counts that can reach 1 are written "label: {count}"; the guard
  test covers step text, notes, readouts, tiles and changed lines.
- A reply never arrives before the work it reports; a flow's float never sits on a node where that flow fails in
  every mode it plays (the PR 4 guard test); widget names never collide with an existing CUSTOM widget.
- Kubernetes defaults as documented today: a node is marked NotReady after 50 s without a status update
  (node-monitor-grace-period, 40 s before v1.32), its pods are evicted after a further 300 s (default toleration),
  and a terminating pod gets SIGTERM, 30 s (terminationGracePeriodSeconds), then SIGKILL.
- Cross-references: Linux 12 processes, Linux 13 signals; Microservices 7 service discovery, 15 Docker, 16
  Kubernetes, 19 tracing; System Design 28 timeouts, retries and circuit breakers.
- `tx-ms-` CSS prefix, no `!important`; commits unsigned; never run prettier; tidy dev-server files.

## Review Focus

1. Slider ends (buildsPerDay 5/200, memLimitMb 128/1024, replicas 1/9, maxUnavailable 0/2 with replicas 1,
   badFailPct 10/100, canaryPct 0/100): counts whole, durations formatted, nothing reads "1 pods".
2. A memory limit below the peak always shows the kill (exit 137) and never "fits"; at or above, never a kill.
3. Losing a node with one replica is an outage until the pods move; with two or more spread over three nodes, some
   capacity is always left (model test over 1–9 replicas).
4. A rolling update with maxUnavailable 0 never drops below the replica count; maxUnavailable can't exceed replicas.
5. A canary at 0% sends no calls to the new version and at 100% sends all (scene weights come from outputs).

---

### Task 1: lesson 15, Docker, with the `image` widget

**Interfaces:** Produces `dockerModel`; `dockerLesson` (id `ms-docker`, level 2, components `app-server`;
buildsOn `linux-processes`); widget `image` (reads `dockerStage` and the outputs below).

Model (`defaults: { buildsPerDay: 40, memLimitMb: 512, mode: 0 }`):
- Drift: `envDiffs` 3 (Node 22.11 vs 18.20, libvips 8.15 vs 8.10, OpenSSL 3.0 vs 1.1), `envDiffsFixed` 0.
- Image: layers debian:bookworm-slim 75 MB, Node 22.11 110 MB, npm ci 180 MB, app code 2 MB → `imageMb` 367,
  `layerCount` 4.
- Layers: npm ci takes 90 s, the code 2 s: `badRebuildSec` 92, `goodRebuildSec` 2, `badPushMb` 182, `goodPushMb` 2;
  `badDailySec` = 92 · builds → 3,680 ("61 min"), `goodDailySec` 80 ("80 s"); `badDailyMb` 7,280, `goodDailyMb` 80;
  5 builds → "8 min" / "10 s"; 200 → "5 h" / "7 min".
- Container: `innerPid` 1, `hostPid` 23514, `containerStartSec` 1, `vmBootSec` 45.
- Limits: Orders peaks at `peakMb` 420; `overLimit` = memLimitMb < 420; `fitsLimit` = 1 − overLimit;
  `oomKillsPerHour` = 6 · overLimit; `exitCode` 137; `hostGb` 16; `perHost` = floor(16384 · 0.9 / memLimitMb) → 28
  (128 → 115, 1024 → 14).
- Modes: 0 drift, 1 image, 2 layers, 3 container, 4 limits.

Steps: works-on-my-laptop, image, layers (buildsPerDay), container (a Linux process with namespaces), limits
(memLimitMb; exit 137 = 128 + 9), recap (limits, data outside the container). Sliders `buildsPerDay` 5–200 step 5
"Builds a day"; `memLimitMb` 128–1024 step 64 "Memory limit" "MB".

Scene: Laptop, Registry (from step 2), Server, containers Orders and Search on the server (from step 4); panel
"The image". Mode 4: Orders' run flow weighted `fitsLimit` (green) or `overLimit` (red reply, float "exit 137");
Orders shows tx-down while over.

- [ ] Failing tests (model, widget, content: modes 4 weights, the kill shown only when over) → run → FAIL.
- [ ] Implement, register, open-entries test gains `ms-docker` → `pnpm vitest run content packages/stage/src/board`
  PASS; screenshot every step.
- [ ] Commit `feat(microservices): lesson 15, Docker, with the image widget`.

### Task 2: lesson 16, Kubernetes, with the `cluster` widget

**Interfaces:** Produces `kubernetesModel`; `kubernetesLesson` (id `ms-kubernetes`, level 2, components
`app-server`, `load-balancer`, `service-registry`; buildsOn `ms-service-discovery`, `ms-docker`, `linux-signals`);
widget `cluster`.

Model (`defaults: { replicas: 3, maxUnavailable: 0, mode: 0 }`; 3 nodes; pods spread with node-3 taking
ceil(r / 3)):
- By hand: `byHandWanted` 3, `byHandRunning` 2, `manualFixSec` 2,400 ("40 min").
- `podReplaceSec` 5 (a deleted pod), `notReadySec` 50, `evictSec` 300, `nodeReplaceSec` 350.
- `podsN3` = ceil(r / 3), `podsN2` = ceil((r − 1) / 3), `podsN1` = the rest; `lostPods` = podsN3;
  `leftPods`; `capacityLeftPct` (1 → 0, 2 → 50, 3 → 67, 4 → 50, 9 → 67); `outageSec` = nodeReplaceSec when none
  are left, else 0.
- Rolling update with maxSurge 1: `mu` = min(maxUnavailable, replicas); `minReady` = replicas − mu; `rolloutSec` =
  ceil(replicas / (mu + 1)) · 20 → 60 (mu 1 → 40, mu 2 → 20); `graceSec` 30.
- Modes: 0 by hand, 1 desired state, 2 self-healing, 3 Service, 4 rolling update.

Steps: by-hand, desired-state, self-healing (replicas), service (readiness probes), rolling-update (maxUnavailable;
SIGTERM, grace, SIGKILL), recap. Sliders `replicas` 1–9 "Replicas"; `maxUnavailable` 0–2 "Max unavailable".

Scene: Checkout (left), Service (from step 4), Control plane (from step 2, subtitle "desired: {replicas} pods"),
node-1, node-2, node-3 (right); node-3 tx-down in modes 0 and 2; panel "The cluster".

- [ ] Failing tests (model incl. outage only at 1 replica and minReady ≥ replicas at mu 0; widget; content) → FAIL.
- [ ] Implement, register, `ms-kubernetes` open → PASS; screenshots.
- [ ] Commit `feat(microservices): lesson 16, Kubernetes, with the cluster widget`.

### Task 3: lesson 17, Service mesh, with the `mesh` widget, and the circuit-breaker component

**Interfaces:** Produces `meshModel`; `meshLesson` (id `ms-service-mesh`, level 3, components `app-server`,
`load-balancer`, `circuit-breaker`; buildsOn `retries-and-circuit-breakers`, `ms-kubernetes`); widget `mesh`;
component `circuit-breaker` (category `reliability`), also listed by System Design lesson 28.

Model (`defaults: { badFailPct: 60, canaryPct: 5, mode: 0 }`):
- In the code: `services` 12, `concerns` 4 (retries, timeouts, TLS, metrics), `placesInCode` 48, `languages` 3.
- Retries: one of Stock's 3 pods fails badFailPct of calls: `failOncePct` = badFailPct / 3 → 20; with the proxy
  retrying twice, `failRetriedPct` = (badFailPct / 300)³ · 100 → 0.8 (rounded to 0.1); `extraCallsPct` = failOnce
  + failOnce² / 100 → 24; ejected after 5 consecutive errors for 30 s: `ejectAfter` 5, `ejectSec` 30.
- mTLS: `certTtlSec` 86,400 ("24 h").
- Canary: 6,000 calls a minute; `canaryCalls` = 6000 · canaryPct / 100 → 300; the new version fails 4%:
  `canaryErrors` = canaryCalls · 0.04 → 12 (100% → 240); `stableWeight` = 100 − canaryPct, `canaryWeight`.
- Cost: `sidecarMb` 50 × 60 pods → `sidecarTotalMb` 3,000; `proxyMs` 1, 2 per hop, 3 hops → `requestAddedMs` 6.
- Modes: 0 in the code, 1 sidecars, 2 retries, 3 mutual TLS, 4 canary, 5 cost.

Steps: in-the-code, sidecars, retries (badFailPct; retry budgets and outlier ejection; SD lesson 28), mtls (identity
certificates, only Orders may call Payments), canary (canaryPct), cost (sidecarless options exist), recap.

Scene: Orders (left) with its proxy, Payments, Stock and Stock v2 (from step 5) each with a proxy (from step 2),
Control plane (from step 2); panel "Who does what".

- [ ] Failing tests (model, widget, content: canary weights from outputs, denied call red) → FAIL.
- [ ] Implement; component JSON + index + SD lesson 28's components; register; `ms-service-mesh` open → PASS;
  screenshots.
- [ ] Commit `feat(microservices): lesson 17, service mesh, with the mesh widget and the circuit-breaker component`.

### Task 4: smoke flow, stage audit and full checks

- [ ] `MS_LESSONS` gains `docker`, `kubernetes`, `service-mesh` (17 open); flow `ms_module5`: lesson 15 "3" →
  layers "2 s" → buildsPerDay 200 → "7 min"; limits memLimitMb 384 → kills "6", 1024 → "14"; lesson 16 "2", self-healing
  "67%" → replicas 1 → "0%"; rolling "3" → maxUnavailable 2 → "1"; lesson 17 "48", retries "0.8%" → badFailPct
  100 → "3.7%", canary "12" → canaryPct 100 → "240"; cheatsheets show numbers.
- [ ] Stage audit on the three lessons: "0 problems". Full checks: vitest, lint, typecheck, next build, smoke
  `subject_page micro_flow ms_subject ms_module1`–`ms_module5`.
- [ ] Commit `test(web): smoke-check Microservices lessons 15 to 17`.
