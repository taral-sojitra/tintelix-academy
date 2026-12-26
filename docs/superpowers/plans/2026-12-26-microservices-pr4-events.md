# Microservices PR 4: Events, part 2 (lessons 11, 12 and 13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lessons 11 (Saga pattern), 12 (CQRS) and 13 (Event sourcing) play end to end; /microservices shows
14 of 19 open and the Events module is complete.

**Architecture:** three board lessons like PRs 1–3, three custom widgets (`saga`, `cqrs`, `ledger`) added to
`MS_CUSTOM` in `packages/stage/src/board/ms-widgets.ts`. No new components (the spec gives PR 4 none).

**Tech Stack:** TypeScript, Zod checks, Vitest (+ jsdom), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`; id, slug, topic, title and buildsOn equal the subject entry (`x:` ids drop the prefix).
- Every number on screen that depends on an input comes from the model; widgets read outputs, never their own
  arithmetic; no counted number is typed into a tile, a `changed` line or a widget (example data such as the
  account's amounts are model outputs too).
- Durations end in `Sec` or `Ms`; never name a rate `…PerSec`; singular-safe wording at slider ends, including
  combinations: counts that can reach 1 are written "label: {count}" (the guard test covers step text, notes,
  readouts, tiles and changed lines).
- A reply never arrives before the work it reports; a `sequence` mode lists flows in causal order.
- Cross-references use the numbers in the subjects: System Design 21 distributed transactions, 22 message queues,
  23 idempotency; Microservices 3 database per service, 9 Kafka, 10 event-driven, 12 CQRS, 19 tracing.
- `tx-ms-` CSS prefix, no `!important`; commits unsigned; never run prettier; tidy dev-server files.

## Review Focus

1. Slider ends and combinations (shipFailPct 0.5/10 with outageMin 5/120; viewsPerMin 1,000/20,000; lagMs 50/2,000;
   eventCount 1,000/50,000 with snapshotEvery 100/5,000): counts stay whole, nothing reads "1 refunds" or similar.
2. Snapshots never make a load slower than a full replay: snapshotEvery above eventCount replays eventCount.
3. Compensations run in reverse order of the steps they undo, and only for steps that were done (content test on
   the saga modes' flow order).
4. Lesson 12's lag mode shows the read arriving before the projection lands, and the fix mode never shows the order
   missing (content test on flow order and colours).
5. The account's balance is the fold of its events, before and after the correction (model test sums them).

---

### Task 1: lesson 11, Saga pattern, with the `saga` widget

**Files:**
- Create: `content/microservices/saga/{model,model.test,scene,steps,cheatsheet,lesson}.ts`
- Modify: `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`,
  `content/microservices/microservices.content.test.ts`

**Interfaces:**
- Produces: `sagaModel`; `sagaLesson` (id `ms-saga`, level 2, components `app-server`, `database`,
  `message-broker`; buildsOn `ms-database-per-service`, `ms-event-driven`, `distributed-transactions`); widget
  `saga` (reads `sagaStage`, `halfDone`, `compensationsPerDay`, `choreoParts`, `refundsHit`, `parkedRefunds`).

Model (`defaults: { ordersPerMin: 40, shipFailPct: 2, outageMin: 60, mode: 0 }`; retries back off 1, 2, 4, 8,
16 min):
- `ordersPerDay` 57,600; `failedPerDay` = round(ordersPerDay · shipFailPct / 100) → 1,152 (0.5% → 288, 10% → 5,760);
  `halfDone` = failedPerDay in mode 0, else 0; `compensationsPerDay` = failedPerDay · 2 → 2,304.
- `sagaSteps` 3, `undoSteps` 2, `choreoParts` 3, `sagaEvents` 6 (OrderPlaced, PaymentTaken, StockReserved,
  ShippingFailed, StockReleased, PaymentRefunded).
- `refundsPerMin` = failedPerDay / 1440 → 0.8; `retryWindowSec` 1,860 ("31 min");
  `refundsHit` = round(refundsPerMin · outageMin) → 48; `parkedRefunds` = round(refundsPerMin · max(0, outageMin −
  31)) → 23 (5 min → 4 hit, 0 parked; 120 min → 96, 71); `storyFailPct` 100; `sagaStage` = mode.
- Modes: 0 half done, 1 compensate, 2 orchestrator, 3 choreography, 4 a compensation fails.

Steps: half-done (shipFailPct), compensate (shipFailPct; note: steps that can't be undone go last), orchestrator,
choreography, compensation-fails (outageMin: retry with backoff, the saga id as an idempotency key, a person
after 31 min), recap. Slider `shipFailPct` 0.5–10 step 0.5 "%"; `outageMin` 5–120 step 5, no unit, label
"Provider outage (min)".

Scene: Orders (left), Payments, Stock, Shipping (right column), Event bus (centre, from step 4), panel "The saga".
Flows: commands from Orders with replies; Shipping's reply is red; compensations amber, Stock's release before
Payments' refund; choreography over the bus in causal order; in mode 4 the refund fails at Payments
(`storyFailPct`).

- [ ] **Step 1: failing tests**: model (numbers above, the out-of-range inputs clamp, "31 min"), widget rows and
  captions per stage, content test that every compensation follows the failure and Stock's undo precedes Payments'.
- [ ] **Step 2: run** `pnpm vitest run content/microservices/saga packages/stage/src/board/ms-widgets.test.ts`
  Expected: FAIL (module and widget missing).
- [ ] **Step 3: implement** model, widget, scene, steps, cheatsheet, lesson; register in `content/index.ts`; add
  `ms-saga` to the open-entries test.
- [ ] **Step 4: run** `pnpm vitest run content packages/stage/src/board` Expected: PASS. Screenshot every step.
- [ ] **Step 5: commit** `feat(microservices): lesson 11, the saga pattern, with the saga widget`.

### Task 2: lesson 12, CQRS, with the `cqrs` widget

**Interfaces:**
- Produces: `cqrsModel`; `cqrsLesson` (id `ms-cqrs`, level 2, components `app-server`, `database`,
  `message-broker`; buildsOn `ms-event-driven`); widget `cqrs` (reads `cqrsStage`, `joinTables`, `joinMs`,
  `readMs`, `viewsPerMin`, `joinSec`, `readSec`, `readModels`, `lagMs`, `exampleReadMs`, `missingPct`,
  `missingFixedPct`).

Model (`defaults: { ordersPerMin: 40, viewsPerMin: 6000, lagMs: 500, mode: 0 }`; a join of 4 tables takes 40 ms,
a read-model lookup 2 ms; shoppers open My orders at moments spread evenly over the 2 s after ordering):
- `readRatio` 150; `joinSec` = viewsPerMin · 40 / 1000 → 240 ("4 min"); `joinCores` = joinSec / 60 → 4;
  `readSec` 12 ("12 s"); 1,000 views → "40 s", 0.7 cores; 20,000 → "13 min", 13 cores.
- `readModels` 2; `missingPct` = min(100, lagMs / 2000 · 100) → 25 (50 ms → 2.5, 2,000 → 100);
  `missingPerMin` = round(ordersPerMin · missingPct / 100) → 10; `missingFixedPct` 0; `exampleReadMs` =
  round(lagMs / 2); `cqrsStage` = mode.
- Modes: 0 one model, 1 split, 2 projections, 3 lag, 4 read your own writes.

Steps: one-model (viewsPerMin), split (viewsPerMin), projections, lag (lagMs; eventual consistency), read-your-writes,
recap (when not to split). Sliders `viewsPerMin` 1,000–20,000 step 1,000, label "Page views a minute";
`lagMs` 50–2,000 step 50 "ms".

Scene: Shopper (left); top row Orders → Orders DB → Event bus (from step 3); bottom row Query API → My orders
(from step 2), Ops dashboard (from step 3); panel "Reads and writes". Mode 3 is a sequence: write, the read
(red: no 7001 yet), then the projection; mode 4: write, read shown from the write's answer (green), projection.

- [ ] **Step 1: failing tests**: model, widget, content test on modes 3 and 4 (order and colours).
- [ ] **Step 2: run** them. Expected: FAIL.
- [ ] **Step 3: implement**; register; open-entries test gains `ms-cqrs`.
- [ ] **Step 4: run** `pnpm vitest run content packages/stage/src/board` Expected: PASS. Screenshot every step.
- [ ] **Step 5: commit** `feat(microservices): lesson 12, CQRS, with the reads-and-writes widget`.

### Task 3: lesson 13, Event sourcing, with the `ledger` widget

**Interfaces:**
- Produces: `eventSourcingModel`; `eventSourcingLesson` (id `ms-event-sourcing`, level 3, components
  `app-server`, `database`; buildsOn `ms-cqrs`); widget `ledger` (reads `ledgerStage`, `amt1`…`amt4`,
  `bal1`…`bal4`, `balance`, `eventCount`, `loadMs`, `snapshotEvery`, `snapLoadMs`, `correction`, `corrected`).

Model (`defaults: { eventCount: 20000, snapshotEvery: 1000, mode: 0 }`; applying one event takes 0.02 ms):
- Account: deposit ₹5,000, withdraw ₹1,200, deposit ₹800, withdraw ₹2,150 → running balances 5,000, 3,800, 4,600,
  2,450; `balance` 2,450; `exampleEvents` 5 (with AccountOpened).
- `loadMs` = eventCount · 0.02 → 400 (1,000 → 20, 50,000 → 1000); `snapLoadMs` = min(eventCount, snapshotEvery) ·
  0.02 → 20 (100 → 2, 5,000 → 100; never above loadMs); `snapshots` = floor(eventCount / snapshotEvery) → 20.
- Correction: the ₹800 deposit should have been ₹80: `correction` 720, `corrected` 1,730.
- Modes: 0 state only, 1 events, 2 replay, 3 snapshots, 4 projections, 5 corrections.

Steps: state-only, events, replay (eventCount), snapshots (snapshotEvery), projections (time travel, CQRS read models,
replay after a projection bug), corrections (append, never edit; versioned event types; erasable personal data kept
out or encrypted with a deletable key), recap. Sliders `eventCount` 1,000–50,000 step 1,000 "Events on the account";
`snapshotEvery` 100–5,000 step 100 "Snapshot every".

Scene: Bank app (left), Accounts service, Accounts table (state, steps 1 only) / Event store (from step 2),
Snapshots (from step 4), Statement read model (from step 5); panel "The account".

- [ ] **Step 1: failing tests**: model (fold, loads, snapshot never slower, correction), widget, content test.
- [ ] **Step 2: run** them. Expected: FAIL.
- [ ] **Step 3: implement**; register; open-entries test gains `ms-event-sourcing`.
- [ ] **Step 4: run** `pnpm vitest run content packages/stage/src/board` Expected: PASS. Screenshot every step.
- [ ] **Step 5: commit** `feat(microservices): lesson 13, event sourcing, with the ledger widget`.

### Task 4: smoke flow, stage audit and full checks

- [ ] `MS_LESSONS` gains `saga`, `cqrs`, `event-sourcing` (14 open); `ms_subject` expects 14 open; new flow
  `ms_module4`: lesson 11 tiles "1,152" → shipFailPct 10 → "5,760", compensation step "2,304", outageMin 120 →
  parked "71"; lesson 12 "4 min" → viewsPerMin 20,000 → "13 min", lag step "25%" → lagMs 2,000 → "100%", fix step
  "0%"; lesson 13 "₹2,450", replay "400 ms" → eventCount 50,000 → "1000 ms", snapshots "20 ms", correction
  "₹1,730"; all three cheatsheets show numbers.
- [ ] Stage audit on the three lessons: Expected "0 problems".
- [ ] Full checks: `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `next build`, smoke flows
  `subject_page micro_flow ms_subject ms_module1 ms_module2 ms_module3 ms_module4`. Expected: all pass.
- [ ] Commit `test(web): smoke-check Microservices lessons 11 to 13`.
