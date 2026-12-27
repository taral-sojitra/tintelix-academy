# Practice PR 5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 45 Practice questions for Microservices and clear PR 4's three deferred minors.

**Architecture:** Questions are TypeScript content files in `content/practice/microservices/`, checked by `checkQuestions` and the content tests. The coverage test learns to skip the type and length rules for modules made only of other subjects' lessons, and gains a per-question slip table for Microservices number questions.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr5-design.md`

## Global Constraints

- 3 questions per Microservices lesson on 3 different steps; all four types in each module with lessons of its own.
- Number answers match the lesson model. Every number question has a `trap` outside the 25% margin that is a mistake a learner would make, and its likely slips are listed and checked outside the margin too.
- Option length rules hold in every covered module with lessons of its own.
- Plain English, no em dashes. Home and the top bar load no lesson content.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **A rounding or unit slip** (per second vs per minute, MB vs Mbit, not rounding up) landing inside 25%. Pinned by the slip table in Task 1, filled in Tasks 2 to 4.
2. **A shared-only module** (Resilience) passing for the wrong reason, or a module with own lessons wrongly exempted. Tested in Task 1 by the exemption keying on lessons whose `home` is another subject.
3. **New questions arrive in site order:** Networks, then Microservices. Tested in Task 1.
4. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 5.
5. **A figure a leftover edit changes** that a smoke flow or cheatsheet quotes. Checked by `suggest_flow` and `net_http_flow` in Task 1.

---

### Task 1: Coverage rules for shared-only modules, the slip table, and PR 4's leftovers

**Files:**
- `content/practice/practice.content.test.ts`
- `apps/web/ui/practice/data.test.ts`
- `content/practice/networks/nat.ts`
- `content/system-design/search-autocomplete/{steps.ts,model.test.ts}`
- `content/networks/http/steps.ts`, `content/networks/lesson-slips.test.ts`

**Interfaces:**
- Produces: `COVERED.microservices: string[]` (module titles), `COMPLETE` gains `"microservices"` in Task 4; `SLIPS: Record<string, number[]>` keyed by question id, required for every number question in a subject listed in `SLIP_CHECKED = ["microservices"]`.

- [ ] **Step 1: Write the failing tests.**
  - `COVERED.microservices = ["Resilience"]`. The type and longest-option checks skip a module whose every lesson has `home` set to another subject. Expected RED: Resilience has no tradeoff question.
  - "keeps the likely slips outside the margin": for every number question whose lesson belongs to a subject in `SLIP_CHECKED`, `SLIPS[q.id]` exists, and every slip and the trap is more than `NUMBER_TOLERANCE × answer` from the answer. It's empty-safe until Task 2.
  - `data.test.ts`: every `ms-` lesson's questions come after every `net-` lesson's in `practiceIndex()` (vacuous until Task 2, so add it now and watch it bite in Task 2).
  - Moving packets has an order question among its own (non-shared) lessons' questions.
  - The autocomplete it-breaks text contains "fewer letters are far worse" and not "one letter is far worse".
  - The HTTP/1.1 test expects "Opening the other connections takes 2 more round trips".
- [ ] **Step 2: Run** `pnpm vitest run content apps/web/ui/practice`. Expected: FAIL on the new assertions.
- [ ] **Step 3: Implement.** The exemption in the coverage test; replace `nat-source-seen` with an order question on `rewrite-out` (out with a new source, back by the port); the two text edits.
- [ ] **Step 4: Run** the same command, lint, typecheck, then smoke `suggest_flow`, `net_nat_flow`, `net_http_flow`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 4's leftovers; coverage rules for shared-only modules`

### Task 2: Foundations and Communication (5 lessons, 15 questions)

**Files:**
- Create: `content/practice/microservices/{service-boundaries,database-per-service,sync-vs-async,rest-vs-grpc,service-discovery}.ts`
- Modify: `content/practice/index.ts` (after Networks), `COVERED.microservices` gains "Foundations" and "Communication", `SLIPS` gains each new number question

The steps are the same as PR 4's content tasks:
1. Write the RED coverage test.
2. Render the lessons with their model outputs, and write the questions from them.
3. Run the tests GREEN, then lint and typecheck.
4. Commit `feat(content): Practice questions for Microservices Foundations and Communication`.

### Task 3: Events (5 lessons, 15 questions)

The files are `kafka-rabbitmq`, `event-driven`, `saga`, `cqrs` and `event-sourcing`. Same shape. Commit `feat(content): Practice questions for Microservices Events`.

### Task 4: Deploying and Observability (5 lessons, 15 questions)

The files are `docker`, `kubernetes`, `service-mesh`, `logging-monitoring` and `distributed-tracing`. Same shape. `COVERED.microservices` then names all 6 modules, and `COMPLETE` gains "microservices". Commit `feat(content): Practice questions for Microservices Deploying and Observability`.

### Task 5: Content check, smoke and checks

- [ ] **Step 1:** Run the content-check pass with a fresh reviewer, then fix what it finds. Each lesson slip gets a test that fails first.
- [ ] **Step 2: Run the checks.**
  - full vitest
  - lint
  - typecheck
  - `next build`, plus the light-page script
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `ms_subject` and `ms_module1` to `ms_module6`, or whichever Microservices flows exist
  - screenshots of a Microservices card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for Microservices`
