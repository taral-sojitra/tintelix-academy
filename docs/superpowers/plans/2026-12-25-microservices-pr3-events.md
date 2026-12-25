# Microservices PR 3: Events, part 1 (lessons 9 and 10) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lessons 9 (Kafka and RabbitMQ) and 10 (Event-driven architecture) play end to end and the components
catalogue gains a message broker; /microservices shows 11 of 19 open.

**Architecture:** two board lessons like PRs 1–2, two custom widgets added to `MS_CUSTOM`, one component JSON.

**Tech Stack:** TypeScript, Zod checks, Vitest (+ jsdom), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`; id, slug, topic and title equal the subject entry.
- Every number on screen comes from the model; widgets read model outputs, not their own arithmetic (PR 2's deferred
  minors 1–2 apply to new code); no counted number is typed into a tile.
- No output name ends in `Sec` unless it is a duration (the PR 2 guard test enforces `PerSec`); singular-safe
  wording at slider ends (the PR 2 guard test covers every step's sliders).
- A reply or answer never arrives before the work it reports (PR 2's Important 1): sequences list replies last.
- `tx-ms-` CSS prefix, no `!important`; commits unsigned; never run prettier; tidy dev-server files.

## Review Focus

1. Slider extremes (retentionDays 1/30, consumers 1/12, partitions 1/12, dupPct 0.1/5): outputs finite and whole
   where counted; the lane widget never shows more lanes than partitions or a consumer number above the group size.
2. Consumers above partitions: the extras are idle and the group rate stops growing (tested at 6 partitions with
   3, 6 and 12 consumers).
3. The event chain in lesson 10 plays in causal order: OrderPlaced before PaymentTaken before StockReserved before
   the email (content test on the mode's flow order).
4. Phone width: event field lists and offsets truncate (stage audit).
5. Cheatsheets show numbers, never `{name}` (smoke).

---

### Task 1: lesson 9, Kafka and RabbitMQ, with the inside-the-broker widget and the message-broker component

**Files:**
- Create: `content/microservices/kafka-rabbitmq/{model,model.test,scene,steps,cheatsheet,lesson}.ts`,
  `content/components/message-broker.json`
- Modify: `content/components/index.ts`, `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`,
  `content/microservices/microservices.content.test.ts`

**Interfaces:**
- Produces: widget `log` (reads `logStage`, `rabbitStored`, `storedMsgs`, `retentionDays`, `headOffset`,
  `loyaltyOffset`, `loyaltyLag`, `replaySec`, `readRate`, `partitions`, `consumers`, `activeConsumers`,
  `idleConsumers`); `kafkaRabbitModel`; `kafkaRabbitLesson` (id `ms-kafka-rabbitmq`, components `app-server`,
  `message-broker`); component `message-broker` (category `messaging`; Kafka's default retention 7 days).

Model (`defaults: { ordersPerMin: 40, retentionDays: 7, consumers: 3, partitions: 6, mode: 0 }`; Loyalty restarted
3 min ago; a consumer reads 5,000 messages a minute):
- `rabbitStored` 0; `rabbitQueues` 3 in mode 1, else 2; `storedMsgs` = ordersPerMin · 1440 · retentionDays;
  `headOffset` = storedMsgs − 1; `loyaltyLag` = ordersPerMin · 3; `loyaltyOffset` = headOffset − loyaltyLag;
  `replaySec` = storedMsgs / 5000 · 60; `activeConsumers` = min(consumers, partitions); `idleConsumers` = the rest;
  `groupRate` = activeConsumers · 5000; `logStage` = mode.
- Modes: 0 RabbitMQ, 1 a new reader, 2 Kafka's log, 3 replay, 4 partitions.

- [ ] **Step 1: failing model tests**: storedMsgs 403,200, headOffset 403,199, loyaltyLag 120, replaySec shows
  "81 min"; retentionDays 30 → 1,728,000 and "5.8 h"; 1 → 57,600; queues 2 / 3; 6 partitions with 3, 6, 12
  consumers → active 3/6/6, idle 0/0/6, groupRate 15,000/30,000/30,000; 1 partition and 12 consumers → active 1;
  extremes finite, mode clamps to 4.
- [ ] **Step 2: failing widget tests**: stage 0 rows "exchange · orders · key order.placed", "queue email · waiting
  0 · deleted on ack", "queue loyalty …" and caption "a message lives until its reader acknowledges it"; stage 1
  adds "queue analytics · new · starts empty" and caption "403,200 orders from the last 7 days were deleted on ack";
  stage 2 rows "topic orders · 403,200 messages kept for 7 days", "Email · offset 403,199 · up to date", "Loyalty ·
  offset 403,079 · 120 behind"; stage 3 "Analytics · offset 0 → 403,199 · replaying" and caption "403,200 messages in
  81 min at 5,000 a minute"; stage 4 six lanes "p0 · c1" … "p5 · c3", no idle line, caption "3 of 3 consumers busy;
  order kept within each partition"; 12 consumers on 6 partitions → lanes c1–c6 and "c7–c12 idle".
- [ ] **Step 3:** run → FAIL. **Step 4:** model, widget (`tx-ms-log`), CSS, component + index.
- [ ] **Step 5:** scene (Orders; RabbitMQ box, then Kafka box in the same place from step 3; Email, Loyalty;
  Analytics from step 2; panel "Inside the broker"), steps (`rabbit` technique, `new-reader` problem, `kafka`
  technique with retentionDays, `replay` solution, `partitions` technique with consumers and partitions, `recap`),
  cheatsheet, lesson; register; the content test lists the new id.
- [ ] **Step 6:** tests → PASS. **Step 7: Commit** `feat(microservices): lesson 9, Kafka and RabbitMQ, with what each keeps`.

### Task 2: lesson 10, Event-driven architecture, with the events widget

**Files:**
- Create: `content/microservices/event-driven/{model,model.test,scene,steps,cheatsheet,lesson}.ts`
- Modify: `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`, the Microservices content test

**Interfaces:**
- Produces: widget `events` (reads `eventStage`, `syncKnows`, `eventKnows`, `thinBytes`, `fatBytes`,
  `callbackRate`, `dupPerDay`, `dupPct`, `dupActed`); `eventDrivenModel` (exports `THIN_EVENT`, `FAT_EVENT`);
  `eventDrivenLesson` (id `ms-event-driven`, components `app-server`, `message-broker`).

Events: thin `{"type":"OrderPlaced","eventId":"9f3c","orderId":7001}` (54 bytes); fat adds
`"items":[{"sku":"TSH-RED-M","qty":2}],"total":2450,"address":"12 MG Road, Pune"` (134 bytes).

Model (`defaults: { ordersPerMin: 40, dupPct: 1, mode: 0 }`):
- `syncKnows` 4, `eventKnows` 0, `subscribers` 5, `chainEvents` 3; `thinBytes`, `fatBytes` computed;
  `callbackRate` = subscribers · ordersPerMin (thin); `ordersPerDay` = ordersPerMin · 1440;
  `dupPerDay` = round(ordersPerDay · dupPct / 100); `dupActed` = 0 in mode 5, else dupPerDay; `eventStage` = mode.
- Modes: 0 Orders calls everyone, 1 publish one event, 2 a chain of events, 3 thin or fat, 4 duplicates,
  5 idempotent readers.

- [ ] **Step 1: failing model tests**: thinBytes 54, fatBytes 134 (and the strings); callbackRate 200; dupPerDay 576,
  dupPct 5 → 2,880, 0.1 → 58; dupActed 0 in mode 5; extremes finite.
- [ ] **Step 2: failing widget tests**: stage 0 "Orders calls · Payments, Stock, Email, Loyalty" and caption "Orders
  knows 4 services"; stage 1 subscribers incl. Recommendations and caption "Orders knows 0 of them; Recommendations
  joined without a change to Orders"; stage 2 rows "OrderPlaced → Payments", "PaymentTaken → Stock", "StockReserved
  → Email"; stage 3 field lists and caption "thin: 54 bytes, then 200 calls back to Orders a minute; fat: 134 bytes,
  no calls back"; stage 4 "Email · sent the receipt twice" and caption "576 duplicates a day at 1% redelivery";
  stage 5 "Email · seen 9f3c already · skipped" and caption "duplicates acted on: 0".
- [ ] **Step 3:** run → FAIL. **Step 4:** model, widget (`tx-ms-evt`), CSS.
- [ ] **Step 5:** scene (Orders, Event bus from step 2, Payments, Stock, Email, Loyalty, Recommendations from step
  2; direct call wires for step 1; the chain flows use the bus wires backwards for each service's own event),
  steps (`calls` problem, `events` solution, `chain` technique, `thin-fat` technique, `duplicates` problem with
  dupPct, `idempotent` solution, `recap`), cheatsheet, lesson; register; content tests: the chain mode lists its
  flows in causal order (Review Focus 3).
- [ ] **Step 6:** tests → PASS. **Step 7: Commit** `feat(microservices): lesson 10, event-driven architecture, with the events up close`.

### Task 3: smoke flow, stage audit and closing checks

- [ ] **Step 1:** `MS_LESSONS` gains both slugs (11 open); add `ms_module3`: lesson 9 tiles "0" kept and step 3
  "403,200", retentionDays 30 → "1,728,000"; step 5 consumers 12 → idle tile "6"; lesson 10 step 1 "4", step 2 "0",
  step 4 "54 bytes", step 5 "576", dupPct 5 → "2,880", step 6 "0"; both cheatsheets; add to the run list.
- [ ] **Step 2:** run `ms_subject ms_module3` → ok; stage audit on both lessons → 0 problems.
- [ ] **Step 3:** full vitest, lint, typecheck, `next build`, smoke `subject_page micro_flow ms_subject ms_module1
  ms_module2 ms_module3` → all pass. **Step 4: Commit** `test(web): smoke-check Microservices lessons 9 and 10`.
