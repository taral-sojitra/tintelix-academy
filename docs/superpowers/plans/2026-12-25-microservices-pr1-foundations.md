# Microservices PR 1: the subject and Foundations (lessons 2–3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** /microservices lists 19 lessons in 6 modules (4 shared with System Design, linked there), and lessons 2
(Service boundaries) and 3 (Database per service) play end to end.

**Architecture:** Content plus board widgets only, the way Networks was built: a subject file, two board lessons
(model, scene, steps, cheatsheet), and three custom widgets in a new `packages/stage/src/board/ms-widgets.ts`
merged into the board's `CUSTOM` registry.

**Tech Stack:** TypeScript, Zod schema checks, Vitest (+ jsdom for widgets), Next.js 16, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`, slugs unprefixed; hook titles ≤ 40 characters (`MAX_TITLE`).
- Every number in a step, tile, readout, widget or cheatsheet comes from the lesson's model.
- Step text: plain words, Markdown only `**bold**` and `{output}` placeholders; prices in ₹.
- New CSS classes use the prefix `tx-ms-`, checked against `packages/stage/src/stage.css` first.
- Commits unsigned (`git -c commit.gpgsign=false commit`); never run prettier; never commit
  `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

1. Slider extremes (crossPct 0/80, cartItems 1/10, fixMin 1/240, ordersPerHour 100/5000, eventLagMs 50/5000):
   outputs stay finite and in range, and each widget agrees with the tiles (tests in Tasks 2 and 3).
2. A shared lesson is counted once across subjects and links to `/system-design/<slug>` (test in Task 1).
3. Every step's board mode runs at least one flow through boxes visible at that step, unless the step's sim is
   `none` (test in Task 2, extended in Task 3).
4. Phone width: long query lines in the schema widget truncate instead of widening the page (stage audit, Task 4).
5. Cheatsheet pages show numbers, never a raw `{name}` (smoke, Task 4).

---

### Task 1: the Microservices subject

**Files:**
- Create: `content/microservices/subject.ts`, `content/microservices/microservices.content.test.ts`
- Modify: `content/subjects.ts`, `apps/web/e2e/stage_audit.py` (`SUBJECTS` gains `"microservices"`)

**Interfaces:**
- Produces: `microservices: Subject` with modules `Foundations, Communication, Events, Resilience, Deploying,
  Observability`; stub ids `ms-<slug>`; shared stubs keep System Design's id, slug, topic and title, with
  `home: "system-design"` and `buildsOn: []`.

Entries (slug · topic · hook title · builds on):
1. shared `monolith-vs-microservices` · Monolith vs microservices · Split it, or keep it whole?
2. `service-boundaries` · Service boundaries (DDD) · Where to draw the lines · 1
3. `database-per-service` · Database per service · Hands off my tables · 2, `sql-vs-nosql`
4. `sync-vs-async` · Sync vs async communication · Wait for the reply, or move on? · 1, `message-queues`
5. `rest-vs-grpc` · REST vs gRPC · Which wire between services? · `api-rest`, `api-grpc`
6. shared `api-gateway` · API gateway · One front door
7. `service-discovery` · Service discovery · Where is Payments right now? · `health-checks`
8. shared `load-balancing` · Load balancing · Who gets the next request?
9. `kafka-rabbitmq` · Kafka and RabbitMQ · Delete when done, or keep the log? · `message-queues`
10. `event-driven` · Event-driven architecture · Say it once, let others react · 4, 9
11. `saga` · Saga pattern · Undo it step by step · 3, 10, `distributed-transactions`
12. `cqrs` · CQRS · One model to write, another to read · 10
13. `event-sourcing` · Event sourcing · Keep every change, not the total · 12
14. shared `retries-and-circuit-breakers` · Timeouts, retries and circuit breakers · Don't kick a slow service
15. `docker` · Docker · Same box on a laptop and in production · `linux-processes`
16. `kubernetes` · Kubernetes · Keep three running, whatever happens · 7, 15, `linux-signals`
17. `service-mesh` · Service mesh · Retries without touching the code · 14, 16
18. `logging-monitoring` · Logging and monitoring · What happened, and is it bad? · 1
19. `distributed-tracing` · Distributed tracing · Which hop made it slow? · 18

Summaries: one sentence each from the HLD's "What the animation shows" column (shared ones start "Shared with
System Design:").

- [ ] **Step 1: Write the failing tests** in `microservices.content.test.ts`:
  - "lists 19 lessons in the HLD's six modules": module titles as above; `lessonSummaries("microservices")` length 19.
  - "links its own lessons under /microservices and the shared ones to System Design": entry 2 is
    `{ id: "ms-service-boundaries", href: "/microservices/service-boundaries", home: "microservices" }`; the four
    shared ones have `href: "/system-design/<slug>"`, `home: "system-design"`, `available: true`, and orders 1, 6,
    8, 14.
  - "only builds on lessons that come earlier, or on another subject's lessons" (as in Networks' test, `ms-` prefix).
  - "counts each shared lesson once, in System Design" for all four ids.
  - "gives every entry a hook title of at most 40 characters".
- [ ] **Step 2:** `pnpm vitest run content/microservices` → FAIL (`getSubject("microservices")` has no modules).
- [ ] **Step 3:** write `subject.ts` (an `l(slug, topic, title, summary, buildsOn)` helper like Networks', mapping
  bare numbers' slugs to `ms-` ids and leaving other subjects' ids as given), use it in `subjects.ts`, add
  `"microservices"` to the audit's `SUBJECTS`.
- [ ] **Step 4:** `pnpm vitest run content` → PASS (the existing "covers all seven subjects" still passes).
- [ ] **Step 5: Commit** `feat(microservices): the subject with 19 lessons; shared ones link to System Design`.

### Task 2: lesson 2, Service boundaries, with the changes and contexts widgets

**Files:**
- Create: `content/microservices/service-boundaries/{model,model.test,scene,steps,cheatsheet,lesson}.ts`,
  `packages/stage/src/board/ms-widgets.ts`, `packages/stage/src/board/ms-widgets.test.ts`
- Modify: `packages/stage/src/board/widgets.ts` (spread `MS_CUSTOM`), `packages/stage/src/stage.css`,
  `content/index.ts`, `content/microservices/microservices.content.test.ts`

**Interfaces:**
- Produces: `MS_CUSTOM: Record<string, Custom>` (Task 3 adds to it); widgets `changes` (reads `split`,
  `changesPerWeek`, `crossPct`) and `contexts` (reads `contextStage`); `boundariesModel: Model`;
  `serviceBoundariesLesson: Lesson` (id `ms-service-boundaries`, components `users`, `app-server`).

Model (`defaults: { changesPerWeek: 20, crossPct: 10, cartItems: 3, mode: 0 }`; clamp crossPct 0–100, cartItems
1–20, changesPerWeek 1–40):
- By layer (Storefront, Business logic, Data access): every change touches 3 → `layerServices` 3,
  `layerDeploys` = 3n, `layerCoordinated` = n; a checkout makes `layerCalls` = 1 + 2·items + 2 (storefront→logic,
  two lookups per item, two writes).
- By capability (Orders, Payments, Stock, Shipping): `capCoordinated` = round(n·crossPct/100),
  `capDeploys` = n + capCoordinated, `capServices` = capDeploys / n; `capCalls` 2 (Orders → Stock once for the
  cart, Orders → Payments).
- Product in four contexts: `sharedFields` 9, `contextFields` 3, `contexts` 4.
- Modes 0 by layer, 1 by capability, 2 contexts, 3 wrong lines; `split` = mode ≥ 1, `contextStage` = mode ≥ 2.

- [ ] **Step 1: Write the failing model tests**: defaults give layer 3 / 60 / 20 / 9 calls and capability "1.1" /
  22 / 2 / 2 calls; crossPct 50 gives capCoordinated 10, capDeploys 30, capServices "1.5"; cartItems 1 → 5 calls,
  10 → 23; crossPct 80 → 16 and 36; NaN or negative inputs fall back to defaults or bounds.
- [ ] **Step 2: Write the failing widget tests**: `changes` at split 0 shows 20 cells all "3" and caption
  "20 changes, each through all 3 layers: 60 deploys"; at split 1 with crossPct 10 shows exactly 2 cells "2"
  (spread out, not adjacent) and caption "2 of 20 changes cross two areas: 22 deploys"; at crossPct 50 the "2"
  count is 10, matching the model's capCoordinated. `contexts` at stage 0 shows one card "Product · 4 teams" with
  9 fields; at stage 1 four cards (Catalog: name, photos, description; Stock: SKU, count; Shipping: weight, size;
  Payments: price, GST rate).
- [ ] **Step 3:** run both → FAIL (no model, no widgets).
- [ ] **Step 4:** write the model, `MS_CUSTOM` with the two widgets (numbers through `formatOutput`), CSS
  (`tx-ms-chg`, `tx-ms-ctx`, truncating long text), and spread `...MS_CUSTOM` into `CUSTOM`.
- [ ] **Step 5:** write scene (layer boxes shown first; capability boxes hidden until step 2; two bottom panels,
  "This week's changes" and "What “Product” means"), steps (ids `by-layer` problem, `by-capability` technique,
  `contexts` technique, `wrong-lines` problem with crossPct 50 and the crossPct control, `fix-lines` solution,
  `recap`), controls `cartItems` (step 1) and `crossPct` (step 4), cheatsheet, lesson; register in `content/index.ts`.
- [ ] **Step 6:** add the content test "runs a flow through visible boxes at every step" over every `ms-` lesson
  (Review Focus 3); run `pnpm vitest run content packages/stage/src/board` → PASS, and `checkContent` clean.
- [ ] **Step 7: Commit** `feat(microservices): lesson 2, service boundaries, with this week's changes and Product in four contexts`.

### Task 3: lesson 3, Database per service, with the schema widget

**Files:**
- Create: `content/microservices/database-per-service/{model,model.test,scene,steps,cheatsheet,lesson}.ts`
- Modify: `ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `content/index.ts`

**Interfaces:**
- Consumes: `MS_CUSTOM` from Task 2.
- Produces: widget `schema` (reads `schemaStage`, `fixMin`, `failedShipments`, `eventLagMs`, `ordersMs`,
  `shippingMs`, `composeMs`); `dbPerServiceModel`; `databasePerServiceLesson` (id `ms-database-per-service`,
  components `app-server`, `database`).

Model (`defaults: { ordersPerHour: 1200, fixMin: 45, eventLagMs: 300, mode: 0 }`; clamp ordersPerHour 1–100,000,
fixMin 0–1,440, eventLagMs 0–60,000):
- `failedShipments` = ordersPerHour·fixMin/60 in mode 1, else 0; `failPct` 100 in mode 1, else 0.
- `joinMs` 8; `ordersMs` 20; `shippingMs` 30; `composeMs` = max (30); `composeSerialMs` = sum (50).
- Modes 0 shared, 1 rename, 2 own data, 3 events, 4 queries; `schemaStage` = mode.

- [ ] **Step 1: Write the failing model tests**: mode 1 defaults → 900 failed shipments; fixMin 10 → 200;
  modes 0, 2–4 → 0; composeMs "30 ms", composeSerialMs "50 ms", joinMs "8 ms"; eventLagMs passes through
  ("300 ms"); extremes stay finite.
- [ ] **Step 2: Write the failing widget tests**: stage 0 lists the shared `orders` table with column `address`
  and both services' queries fine; stage 1 shows the column renamed to `delivery_address` and Shipping's line
  `ERROR: column "address" does not exist` with caption "900 orders can't ship until the fix (45 min)"; stage 2
  shows `GET /orders/7001` answering with `address` unchanged; stage 3 shows `AddressChanged` arriving
  "300 ms later"; stage 4 shows "20 ms and 30 ms at once: 30 ms".
- [ ] **Step 3:** run → FAIL.
- [ ] **Step 4:** write the model and the `schema` widget (+ `tx-ms-sch` CSS with ellipsis).
- [ ] **Step 5:** write scene (shared database first; per-service databases and the support screen hidden),
  steps (ids `shared` problem, `rename` problem with controls `fixMin`, `ordersPerHour`, `own-data` solution,
  `events` technique with `eventLagMs`, `queries` technique, `recap`), cheatsheet, lesson; register.
- [ ] **Step 6:** `pnpm vitest run content packages/stage/src/board` → PASS (the visible-flow test now covers it).
- [ ] **Step 7: Commit** `feat(microservices): lesson 3, database per service, with a rename that breaks Shipping`.

### Task 4: smoke flows, stage audit and closing checks

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py`

- [ ] **Step 1:** add `ms_subject` (/microservices shows "19 lessons in 6 modules · 6 open now" and links
  `/system-design/api-gateway`; Home's Microservices card shows "6 of 19 open") and `ms_module1` (lesson 2:
  tiles 3 / 60 / 9; step 2 tiles "1.1" / 22; step 4 at crossPct 80 shows 16 and the changes widget's caption;
  cheatsheet 200 with "22"; lesson 3: step 2 tile 900, fixMin 10 → 200; step 5 tile "30 ms"; cheatsheet 200),
  and add both to the run list.
- [ ] **Step 2:** run the two flows against the dev server → both ok.
- [ ] **Step 3:** `python3 apps/web/e2e/stage_audit.py http://localhost:3123 microservices/service-boundaries microservices/database-per-service` → no findings.
- [ ] **Step 4:** full `pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `next build`, and smoke
  `subject_page net_flow linux_subject api_subject sql_subject micro_flow ms_subject ms_module1` → all pass.
- [ ] **Step 5: Commit** `test(web): smoke-check the Microservices subject and lessons 2–3`.
