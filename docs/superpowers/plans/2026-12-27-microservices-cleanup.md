# Microservices cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clear the deferred minor findings from Microservices PRs 1–6 (#165–#170) in one PR.

**Architecture:** Lesson copy and data fixes in `content/microservices/*`; one new optional board field (`faint`) so a flow's idle wire is drawn only in the modes that use it; the board's flow-visibility rule moves to `@tintelix/schema` so the content test shares it; a cross-package guard in `apps/web` renders every Microservices widget at every combination of each step's slider ends.

**Tech Stack:** TypeScript, Zod, Vitest (jsdom), Next.js 16.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`. The findings are the `minor (deferred)` lines in the six PR ledgers.

## Global Constraints

- Output names format by suffix (…Ms, …Sec, …Pct); never "1 <plural>" on screen.
- CSS uses the `tx-ms-` prefix and no `!important`.
- Entering a step resets inputs to `defaults ⊕ step.model` (`packages/stage/src/player.ts` `enter`), so a guard needs only the step's own controls.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

- A flow with `faint` still animates when its mode runs it. The window only hides the idle (faint) wire.
- Lessons without `faint` keep exactly today's wires.
- Every widget at every slider-end combination shows no NaN, undefined, Infinity, raw `{name}` or "1 <plural>".
- The duplicate animation's weight is 0 at no duplicates and grows with dupPct.
- The shared visibility rule matches the board's old rule: a missing `from` is fine, and `fail.at` must be visible.

---

### Task 1: Lesson copy and data

**Files:** `content/microservices/{service-boundaries,sync-vs-async,rest-vs-grpc,kafka-rabbitmq,event-driven,saga}/*`, `content/components/service-registry.json`, `content/microservices/microservices.content.test.ts`, `packages/stage/src/board/ms-widgets.ts`, `ms-widgets.test.ts`, `stage.css`, `apps/web/e2e/lesson_smoke.py` (if expected text changes)

- [ ] Write failing tests:
  - Lesson 2's wrong-lines step no longer says "every checkout asks Payments"; it ties the calls to split rules.
  - Lesson 4's tiles quote `{asyncLost}`, `{waitServices}` and `{laterServices}` (0, 2 and 3).
  - Lesson 5's text and the wire widget quote `{frameBytes}` (5) and `{stockInstances}` (3).
  - The registry's 90 s says it is Eureka's default lease, checked every 60 s.
  - The `e_dup` weight is the output `dupWeight` (dupPct / 10).
  - Lesson 9's partitions step names Analytics' group; step 1 doesn't say routing suits retries; RabbitMQ Streams is mentioned.
  - The saga model no longer returns refundsPerMin, sagaSteps, undoSteps or ordersPerDay.
  - Lesson 18's chart shows a "0%"/"10%" scale.
- [ ] Run them and watch them fail.
- [ ] Implement.
- [ ] Run `pnpm vitest run content packages/stage/src/board`.
- [ ] Commit.

### Task 2: Board engine — `faint` window and the shared visibility rule

**Files:** `packages/schema/src/board.ts` (field `faint?: { from?: number; to?: number }` on a flow; export `flowShows(flow, visible)`), `packages/stage/src/scenes/board.ts`, `content/microservices/{database-per-service,service-mesh}/scene.ts`, the content test, the board tests.

- [ ] Write failing tests:
  - `flowShows` keeps the board's rule.
  - The content test's "run a flow through visible boxes" uses `flowShows`.
  - Lesson 3's `ask`/`event` flows carry `faint` from modes 2/3.
  - Lesson 17's `denied` flow carries `faint.to` 3.
  - `wireStyles` leaves a flow's idle wire undrawn outside its window, still draws its wire when running, and is unchanged for flows without `faint`.
- [ ] Watch them fail.
- [ ] Implement.
- [ ] Run tests.
- [ ] Commit.

### Task 3: Widgets read the model; names and tidying

**Files:** `ms-widgets.ts` and tests, `stage.css`, `content/microservices/{service-boundaries,event-sourcing}/model.ts` and tests, `content/index.ts`, `apps/web/e2e/lesson_smoke.py`

- [ ] Write failing tests:
  - The changes widget's caption uses `layerDeploys`/`capDeploys`/`capCoordinated`.
  - The contexts widget uses `contexts`.
  - The chain widget turns red from `timeoutPct`, not its own comparison.
  - The account widget reads `accountStage`, with classes `.tx-ms-acct-*`.
  - The boundaries model drops `layerCoordinated`.
- [ ] Watch them fail.
- [ ] Implement.
- [ ] Rename the `ms` helper to `fmt`, drop the two `!important` rules (use a two-class selector), move the Microservices imports out of the Linux block, and trim the extra blank lines in the smoke file.
- [ ] Run tests.
- [ ] Commit.

### Task 4: Cross-package guards in apps/web

**Files:** `packages/stage/src/index.ts` (export `widgetHtml`, `paintWidget`), `apps/web/ui/lesson/microservices-guard.test.ts`

- [ ] Write the guard: for every Microservices lesson, step, and combination of {min, default, max} over the step's controls, fill the step text, note, readouts, mode tiles and changed lines, and render every board widget; expect no "1 <plural>", NaN, undefined, Infinity or `{`.
- [ ] Write the wire test: the widget's JSON and frame rows equal the model's `RESERVE_JSON` and its gRPC frame.
- [ ] Fix anything the guard finds.
- [ ] Run tests.
- [ ] Commit.

### Task 5: Checks

- [ ] Run `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck` and `next build`.
- [ ] Run the stage audit on lessons 2, 3, 4, 5, 9, 10, 17 and 18.
- [ ] Run the smoke flows `ms_subject` and `ms_module1`–`ms_module6`.
- Expected: all clean.
