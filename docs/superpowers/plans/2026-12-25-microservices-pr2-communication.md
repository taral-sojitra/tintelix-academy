# Microservices PR 2: Communication (lessons 4, 5 and 7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lessons 4 (Sync vs async), 5 (REST vs gRPC) and 7 (Service discovery) play end to end, and the components
catalogue gains a service registry; /microservices shows 9 of 19 open.

**Architecture:** three board lessons like PR 1's (model, scene, steps, cheatsheet, lesson), three custom widgets
added to `MS_CUSTOM` in `packages/stage/src/board/ms-widgets.ts`, and one component JSON.

**Tech Stack:** TypeScript, Zod checks, Vitest (+ jsdom), `@tintelix/api`'s protobuf encoder, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`; id, slug, topic and title equal the subject entry; hook titles ≤ 40 characters.
- Every number in a step, tile, readout, widget or cheatsheet comes from the lesson's model; widgets read model
  outputs rather than recomputing them (PR 1's deferred minor 2, applied to new widgets).
- Step text: plain words, Markdown only `**bold**` and `{output}` placeholders; singular-safe wording at slider
  minimums (no "1 items").
- New CSS classes use the prefix `tx-ms-`; commits unsigned; never run prettier; tidy the dev-server files.

## Review Focus

1. Slider extremes (emailMs 50/5000, downMin 1/60, callsPerSec 100/2000, slowMs 100/2000, ordersInstances 1/6,
   ttlSec 3/60, cacheSec 1/60): outputs finite, whole where they count things, and widgets agree with tiles.
2. The checkout timeline: total under the timeout shows no failure; over it, the failure share is 100% (both
   sides of the boundary tested at emailMs 1820 and 1830).
3. Every step runs a flow through visible boxes (the PR 1 content test covers new lessons automatically).
4. Phone width: the wire widget's hex line and long names truncate instead of widening (stage audit).
5. Cheatsheets show numbers, never a raw `{name}` (smoke).

---

### Task 1: lesson 4, Sync vs async, with the checkout timeline widget

**Files:**
- Create: `content/microservices/sync-vs-async/{model,model.test,scene,steps,cheatsheet,lesson}.ts`
- Modify: `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`

**Interfaces:**
- Produces: widget `chain` (reads `ordersMs`, `paymentMs`, `stockMs`, `emailMs`, `publishMs`, `timeoutMs`,
  `checkoutMs`, `async`); `syncAsyncModel`; `syncVsAsyncLesson` (id `ms-sync-vs-async`, components `users`,
  `app-server`).

Model (`defaults: { emailMs: 300, downMin: 10, ordersPerMin: 40, mode: 0 }`; Orders 20 ms, Payments 120, Stock 40,
publish 2, gateway timeout 2,000 ms, Email sends 200 a minute once back, each service 99.9% up):
- `syncMs` = 20 + 120 + 40 + emailMs; `asyncMs` = 182; `checkoutMs` = syncMs in modes 0–1, else asyncMs;
  `async` 0/1; `timeoutPct` = 100 when modes 0–1 and syncMs > 2,000, else 0.
- `syncAvail` = 99.9⁴ %, `asyncAvail` = 99.9³ %; `syncServices` 4, `asyncServices` 3.
- `backlog` = round(ordersPerMin · downMin); `catchUpMin` = backlog / (200 − ordersPerMin);
  `syncFailed` = backlog; `emailDown` 1 in mode 3.
- Modes: 0 sync chain, 1 slow email, 2 publish an event, 3 email down, 4 which calls wait.

- [ ] **Step 1: failing model tests**: defaults 480 ms sync, 182 async, timeoutPct 0; emailMs 2500 in mode 1 →
  2680 and 100; emailMs 1820 → 2000 and 0, 1830 → 2010 and 100; mode 2 at emailMs 5000 → checkoutMs 182 and 0;
  syncAvail "99.6%", asyncAvail "99.7%"; mode 3 → backlog 400, catchUpMin "2.5", syncFailed 400; downMin 1 → 40;
  extremes finite, mode clamps to 4.
- [ ] **Step 2: failing widget tests**: four segments labelled "Orders 20 ms", "Payments 120 ms", "Stock 40 ms",
  "Email 300 ms", caption "480 ms for one checkout", timeout marker shown; emailMs 2500 → caption
  "2680 ms needed; the gateway gives up at 2000 ms" and the Email segment wider than Payments'; async → last
  segment "publish 2 ms", marker hidden, caption "182 ms for one checkout; email reads it later".
- [ ] **Step 3:** run → FAIL. **Step 4:** model, widget (`tx-ms-chn`), CSS.
- [ ] **Step 5:** scene (Shoppers, Orders, Payments, Stock, Email; Message broker, Loyalty, Analytics hidden until
  steps 3 and 5; bottom panel "One checkout, start to finish"; Email marked down in mode 3 via a state; broker
  text widget "{backlog} messages waiting" when emailDown), steps (`chain` problem, `slow-email` problem with
  emailMs 2500 and the emailMs control, `publish` solution, `outage` technique with the downMin control,
  `choosing` technique, `recap`), cheatsheet (`cheatsheetInputs { mode: 3 }`), lesson; register; the content test
  "are written for the open entries" lists the new id.
- [ ] **Step 6:** `pnpm vitest run content packages/stage/src/board` → PASS. **Step 7: Commit**
  `feat(microservices): lesson 4, sync vs async, with the checkout timeline`.

### Task 2: lesson 5, REST vs gRPC, with the on-the-wire widget

**Files:**
- Create: `content/microservices/rest-vs-grpc/{model,model.test,scene,steps,cheatsheet,lesson}.ts`
- Modify: `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`

**Interfaces:**
- Consumes: `encodeMessage`, `grpcFrame`, `hex` from `@tintelix/api` (model and model test only).
- Produces: widget `wire` (reads `wireStage`, `jsonBytes`, `protoBytes`, `deadlineMs`, `stockBudgetMs`,
  `restWastedMs`, `share1Pct`–`share3Pct`, `idleInstances`, `busiestPct`); `restGrpcModel`; `restVsGrpcLesson`
  (id `ms-rest-vs-grpc`, components `app-server`, `load-balancer`).

The call: Orders asks Stock to reserve `{ orderId: 7001, sku: "TSH-RED-M", quantity: 2 }`. As JSON it is
`{"orderId":7001,"sku":"TSH-RED-M","quantity":2}` (47 bytes); as protobuf fields 1 varint, 2 string, 3 varint it
is 16 bytes, framed `00 00 00 00 10 08 d9 36 12 09 54 53 48 2d 52 45 44 2d 4d 18 02`.

Model (`defaults: { callsPerSec: 500, slowMs: 800, ordersInstances: 1, mode: 0 }`; a call takes 40 ms; an HTTP/2
connection carries 100 streams; gateway deadline 300 ms; Orders' own work 50 ms; REST per-hop timeout 1,000 ms;
3 Stock instances):
- `jsonBytes` = JSON length, `protoBytes` = encoded length (both computed); `inFlight` = ceil(callsPerSec · 0.04);
  `h1Conns` = inFlight; `h2Conns` = ceil(inFlight / 100).
- `stockBudgetMs` = 250; `restWastedMs` = max(0, min(slowMs, 1000) − 250); `grpcWastedMs` 0.
- Shares: connections are given out in turn by a layer 4 balancer — mode 0 has ordersInstances · h1Conns
  connections, modes 1–3 one per Orders instance, mode 4 balances each call (even); `share1Pct`–`share3Pct`,
  `busiestPct`, `idleInstances`.
- Modes: 0 REST over HTTP/1.1, 1 gRPC over HTTP/2, 2 deadlines, 3 one connection, 4 balance each call; `wireStage`
  = mode; `perCall` 1 in mode 4.

- [ ] **Step 1: failing model tests**: jsonBytes 47, protoBytes 16 and the frame hex above (via `hex(grpcFrame(...))`);
  500 calls/s → 20 HTTP/1.1 connections, 1 HTTP/2 connection; 2000 → 80 and 1; mode 0 shares 35/35/30; modes
  1–3 with 1 instance → 100/0/0, idle 2; 2 instances → 50/50/0; 4 → 50/25/25; mode 4 → 33% each, idle 0;
  slowMs 800 → restWastedMs 550, 200 → 0, 2000 → 750; grpcWastedMs 0.
- [ ] **Step 2: failing widget tests**: stage 0 shows the JSON body and caption "47 bytes of JSON; headers sent as
  text with every call"; stage 1 the hex frame and caption "16 bytes, plus 5 bytes of framing; repeated headers
  shrink to a few bytes"; stage 2 rows "grpc-timeout: 300m" and "grpc-timeout: 250m" and caption "with REST, Stock
  would work on for 550 ms after the gateway gave up"; stage 3 rows "100% of calls", "0% of calls", "0% of calls"
  and caption "one connection per Orders instance: 2 of 3 instances idle"; stage 4 caption "each call balanced on
  its own: 33% each".
- [ ] **Step 3:** run → FAIL. **Step 4:** model, widget (`tx-ms-wire`, hex line truncating), CSS.
- [ ] **Step 5:** scene (API gateway, Orders, Load balancer with "per connection"/"per call" text widgets, Stock 1–3,
  bottom panel "On the wire"; flows to each Stock weighted by the share outputs), steps (`rest` problem with
  callsPerSec, `grpc` technique, `deadlines` technique with slowMs, `sticky` problem with ordersInstances,
  `per-call` solution, `recap`), cheatsheet, lesson; register.
- [ ] **Step 6:** tests → PASS. **Step 7: Commit** `feat(microservices): lesson 5, REST vs gRPC, with what goes on the wire`.

### Task 3: lesson 7, Service discovery, with the address-book widget and the service-registry component

**Files:**
- Create: `content/microservices/service-discovery/{model,model.test,scene,steps,cheatsheet,lesson}.ts`,
  `content/components/service-registry.json`
- Modify: `content/components/index.ts`, `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`

**Interfaces:**
- Produces: widget `addresses` (reads `registryStage`, `ttlSec`, `cacheSec`); `discoveryModel`;
  `serviceDiscoveryLesson` (id `ms-service-discovery`, components `app-server`, `service-registry`); component
  `service-registry` (category `traffic`; Eureka's real defaults: heartbeat every 30 s, dropped after 90 s).

Model (`defaults: { callsPerSec: 20, fixMin: 20, ttlSec: 15, cacheSec: 30, callers: 50, mode: 0 }`; 3 Payments
instances at 10.0.2.31–.33, old ones at 10.0.2.15–.17):
- `hardFailPct` 100 in mode 0; `hardFailed` = callsPerSec · fixMin · 60; `windowSec` = ttlSec + cacheSec;
  `deadSharePct` = 100 / 3; `crashFailed` = round(callsPerSec · windowSec / 3); `deadFailPct` 100 in modes 2–3;
  `crashed` 1 in modes 2–3; `lookupsPerSec` = callers / cacheSec; `registryStage` = mode.
- Modes: 0 hard-coded, 1 registry, 2 crash, 3 tuning, 4 server-side.

- [ ] **Step 1: failing model tests**: hardFailed 24,000; windowSec 45; crashFailed 300; deadSharePct "33%";
  lookupsPerSec "1.7"; cacheSec 1 → 50 lookups and 107 failed; ttlSec 3 + cacheSec 1 → 27; extremes finite.
- [ ] **Step 2: failing widget tests**: stage 0 the config line listing 10.0.2.15–.17 and caption "the file still
  lists the old addresses"; stage 1 three rows "10.0.2.31:8080 · healthy" … and caption "Orders caches this list
  for 30 s"; stage 2 Payments 3 "10.0.2.33:8080 · crashed, no heartbeat" marked bad and caption "dropped after
  15 s; Orders' copy can be 30 s older"; stage 4 "payments.shop.svc.cluster.local" → "10.96.0.20".
- [ ] **Step 3:** run → FAIL. **Step 4:** model, widget (`tx-ms-adr`), CSS, component JSON + index.
- [ ] **Step 5:** scene (Orders; old address box for step 1; Service registry hidden until step 2; Payments 1–3;
  stable-name box for step 5; Payments 3 down in modes 2–3; bottom panel "The address book"), steps
  (`hard-coded` problem, `registry` solution, `crash` problem with ttlSec, `tuning` technique with cacheSec,
  `server-side` technique, `recap`), cheatsheet, lesson; register.
- [ ] **Step 6:** tests → PASS (`checkContent` knows the new component). **Step 7: Commit**
  `feat(microservices): lesson 7, service discovery, with the address book and a service registry component`.

### Task 4: smoke flow, stage audit and closing checks

- [ ] **Step 1:** `MS_LESSONS` gains the three slugs (so `ms_subject` expects 9 open); add `ms_module2`: lesson 4
  step 2 tile "100%" then emailMs 1500 → "0%"; step 4 broker text "400 messages waiting"; lesson 5 tiles 47 / 20,
  step 2 tiles 16 / 1, step 4 busiest "100%", ordersInstances 3 → "33%"; lesson 7 step 1 tile 24,000, step 3 tile
  300, cacheSec 1 → 107; each cheatsheet 200 with a number and no `{`. Add to the run list.
- [ ] **Step 2:** run `ms_subject ms_module2` → ok; stage audit on the three lessons → 0 problems.
- [ ] **Step 3:** full vitest, lint, typecheck, `next build`, smoke `subject_page net_flow micro_flow ms_subject
  ms_module1 ms_module2` → all pass. **Step 4: Commit** `test(web): smoke-check Microservices lessons 4, 5 and 7`.
