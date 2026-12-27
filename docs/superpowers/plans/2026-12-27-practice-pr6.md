# Practice PR 6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unlock walkthrough-lesson questions by walkthrough progress, add 60 Practice questions for APIs, and clear PR 5's four deferred minors.

**Architecture:** The store keeps a walkthrough step beside tasks progress; the APIs walkthrough reports its step; Practice reads the walkthrough step for walkthrough lessons. Questions are TypeScript content files in `content/practice/apis/`, checked by the content tests, with number questions pinned to the walkthrough's checked figures instead of a model.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, idb, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr6-design.md`

## Global Constraints

- 3 questions per APIs lesson on 3 different walkthrough steps; choice, tradeoff and order in every module; number questions only on figures a walkthrough step checks.
- Status codes are asked as choice questions, never numbers.
- No question repeats its lesson's predict step or tasks.
- Option length rules hold in every covered module. Plain English, no em dashes.
- Home and the top bar load no lesson content.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **An APIs question offered before its step is read**, or never offered after it is. Tested in Task 1 (unit tests on the progress map, plus an `api_practice_flow` smoke).
2. **A learner who finished an APIs lesson before this PR** (tasks done, no walkthrough step saved). Tested in Task 1: `done` counts as walked to the end.
3. **Tasks progress changing meaning** (Home's "3 of 5", the subject page). Tested in Task 1: saving a walkthrough step leaves `furthestStep`, `lastStep` and `done` alone.
4. **A number question whose figure the walkthrough doesn't check.** Tested in Task 2's walkthrough-figure test.
5. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 6.

---

### Task 1: Walkthrough progress unlocks walkthrough-lesson questions

**Files:**
- `packages/store/src/index.ts`, `packages/store/src/store.test.ts`
- `apps/web/ui/api/{ApiWalkthrough.tsx,ApiWalkthrough.test.tsx,ApiLessonView.tsx}`
- `apps/web/ui/practice/{due.ts,data.ts,due.test.ts,data.test.ts}`
- `apps/web/e2e/lesson_smoke.py` (new `api_practice_flow`)

**Interfaces:**
- Produces: `LessonProgress.walkStep?: number`; `Store.saveWalkStep(id: string, step: number): Promise<void>`; `PracticeIndex.walk: string[]` (lesson ids whose questions sit on walkthrough steps); `furthestByLesson(progress: LessonProgress[], walk: ReadonlySet<string>): Map<string, number>` in `due.ts`.

- [ ] **Step 1: Write the failing tests.**
  - store: `saveWalkStep("api-rest", 3)` then `saveWalkStep("api-rest", 1)` leaves `walkStep` 3; it keeps an existing record's `furthestStep`, `lastStep` and `done`; on a lesson with no record it creates one as opening does (`furthestStep` 0, `done` false).
  - `furthestByLesson`: a walkthrough lesson reads `walkStep` (−1 when unset), or `Infinity` when `done`; any other lesson reads `furthestStep`.
  - `practiceIndex().walk` holds every API, SQL and Linux lesson id, and no System Design one.
  - `ApiWalkthrough` calls `onStep` with 0 once opened, then with each step moved to.
  - The site-order test: questions follow the subjects' order on the site (each subject's questions in one run, runs in `subjects` order). It replaces the two Networks and Microservices order tests.
- [ ] **Step 2: Run** `pnpm vitest run packages/store apps/web/ui/practice apps/web/ui/api`. Expected: FAIL.
- [ ] **Step 3: Implement.** `ApiLessonView` passes `onStep={(i) => void store.saveWalkStep(lesson.id, i)}`; `countDue` and the session data use `furthestByLesson`.
- [ ] **Step 4: Run** the same tests, lint, typecheck; then smoke `api_walkthrough`, `api_tasks`, `practice_flow` and the new `api_practice_flow`: walk an APIs lesson to its third step, and Practice offers only that lesson's questions on its first three steps. It runs green only once Task 3 adds questions; until then it checks that no APIs card is offered before walking. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): walkthrough progress unlocks walkthrough-lesson questions`

### Task 2: PR 5's leftovers and the rules for APIs questions

**Files:** `content/practice/practice.content.test.ts`, `content/{networks,microservices}/lesson-slips.test.ts`, the lessons the wider scan finds, `content/practice/microservices/saga.ts`.

**Interfaces:**
- Produces: `WALK_FIGURES: Record<string, { step: string; items?: true; header?: string }>`: each number question on a walkthrough lesson names the step whose `expect.items` or `expect.headers[header]` equals its answer. `SLIP_CHECKED` gains `"apis"`. `COVERED.apis: string[]`.

- [ ] **Step 1: Write the failing tests.**
  - A number question needs a `model`, or, on a walkthrough lesson, a `WALK_FIGURES` entry whose figure equals the answer.
  - Types: a module whose lessons have no model needs choice, tradeoff and order; number is optional there.
  - No APIs question's prompt repeats its lesson's predict `ask` or a task's prompt.
  - The slip check requires at least one slip.
  - "Own" lessons: `!l.home || l.home === subject`.
  - The two "a before a live number" scans ignore case and read tiles and readouts.
  - `saga-who-runs-it` links to `choreography`.
- [ ] **Step 2: Run** `pnpm vitest run content`. Expected: FAIL on the scans and the saga link.
- [ ] **Step 3: Implement.** Reword what the scans find (the saga cheatsheet, the CQRS and discovery tiles, the Docker readout, and anything in Networks); relink the saga question.
- [ ] **Step 4: Run** the same, lint, typecheck, and the smoke flows for the lessons reworded. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 5's leftovers; rules for walkthrough-lesson questions`

### Task 3: HTTP basics (6 lessons, 18 questions)

**Files:** create `content/practice/apis/{what-is-an-api,request-and-response,http-methods,status-codes,headers,json}.ts`; modify `content/practice/index.ts` (after Networks), `COVERED.apis` gains "HTTP basics", plus `WALK_FIGURES` and `SLIPS` for any number question.

The steps are the same as the earlier content tasks:
1. Write the RED coverage test.
2. Render the walkthroughs (steps, bodies, requests, checked figures and predict steps), and write the questions from them.
3. Run the tests GREEN, then lint and typecheck.
4. Commit `feat(content): Practice questions for APIs HTTP basics`.

### Task 4: Designing REST APIs (6 lessons, 18 questions)

The files are `rest`, `endpoints`, `parameters`, `pagination`, `versioning` and `openapi`. Same shape. Commit `feat(content): Practice questions for APIs Designing REST APIs`.

### Task 5: Security, Reliability and Beyond REST (8 lessons, 24 questions)

The files are `api-keys`, `oauth-jwt`, `cors`, `rate-limiting`, `idempotency`, `graphql`, `grpc` and `webhooks`. Same shape. `COVERED.apis` then names all 5 modules, and `COMPLETE` gains "apis". Commit `feat(content): Practice questions for APIs Security, Reliability and Beyond REST`.

### Task 6: Content check, smoke and checks

- [ ] **Step 1:** Run the content-check pass with a fresh reviewer, then fix what it finds. Each lesson slip gets a test that fails first.
- [ ] **Step 2: Run the checks.**
  - full vitest, lint, typecheck
  - `next build`, plus the light-page script
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `api_practice_flow`, `api_subject`, `api_walkthrough`, `api_tasks` and `api_module1` to `api_module5`
  - screenshots of an APIs card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for APIs`
