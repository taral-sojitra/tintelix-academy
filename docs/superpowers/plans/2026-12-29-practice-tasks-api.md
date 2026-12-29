# Practice task cards, PR 2 (API tasks) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Solved API tasks come back as Practice cards, sent again in the page against the lesson's shop. This PR also clears PR 1's minors.

**Architecture:**
- Task card content becomes a union by subject.
- Practice's index derives its solved-pref list and question order from `fresh`, so Home carries less.
- `ApiTaskCard` calls `checkApiTask` in the page.
- A shared `TaskHelp` gives both cards Show hint and a confirmed Show the solution.
- `takeTaskLink` serves both task pages.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest with jsdom, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-29-practice-tasks-api-design.md`

## Global Constraints

- **Card ids:** `task:<lessonId>/<taskId>`, at level 2. An API task unlocks once it's in the pref `api-tasks:<lessonId>`.
- **The check:** `checkApiTask(task, input, direct, lesson.shop)`.
- **Marking:** as in PR 1. Show the solution needs a second press ("Show it") before it marks the card wrong.
- **Home's index:** no more than PR 1's size, measured as gzipped JSON of `practiceIndex()`.
- **Copy:** plain English, no em or en dashes.
- **Commits:**
  - Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.
  - Commits are unsigned.

## Review Focus

1. **A lesson with shop options** (API keys, OAuth, rate limits, idempotency): the card's check passes the lesson's own `shop`, so its solution passes. Tested in Task 2 over every API task's solution.
2. **A request that doesn't parse**, or sends nothing: the lesson's parse feedback shows, and the card stays unmarked. Tested in Task 2.
3. **A mis-tap on Show the solution:** nothing is marked until "Show it". Tested in Task 2.
4. **Home's payload with 65 more tasks:** stays under PR 1's size. Measured in Task 1.
5. **A phone-width API card,** whose reply (headers and JSON) can be wide: no page-wide sideways scroll. Checked by screenshots in Task 4.

---

### Task 1: API tasks join the deck, and Home's index slims

**Files:**
- `apps/web/ui/practice/data.ts`
- `apps/web/ui/practice/due.ts`
- Tests: `apps/web/ui/practice/data.test.ts`, `apps/web/ui/practice/DueCard.test.tsx`

**Interfaces:**
- **Produces:**
  - `TaskCardContent` becomes `SqlTaskContent | ApiTaskContent`, where `ApiTaskContent = { subject: "api"; lessonId; slug; title; task: ApiTask; shop?: ShopOptions }`.
  - `PracticeIndex = { fresh: FreshEntry[]; cards: string[]; walk: string[] }`, where `FreshEntry = { card; lesson; at; pref? }`. A task's id is the part of its card after the `/`.
  - `solvedPrefs(index)` derives from `fresh`. `taskLink` gives `/apis/<slug>?task=<id>` for API lessons.

- [ ] **Step 1: Write the failing tests:**
  - "offers a solved API task as a new card, linking to /apis/<slug>?task=".
  - "makes an API task card carry its lesson's shop options", using a lesson with `shop`.
  - "keeps Home's index no bigger than PR 1's": gzipped JSON ≤ 28,000 bytes, with `node:zlib`.
  - Update the tests that read `index.questions` to read `fresh` (card `q:<id>`).
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/practice`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Add API lessons to the task map and `TASK_PREFS.api`. Drop `questions`, `tasks` and `task` from the index.
- [ ] **Step 4: Run** the tests, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): solved API tasks join the deck; Home's index slims`

### Task 2: The API task card, and shared task help

**Files:**
- Create: `apps/web/ui/practice/ApiTaskCard.tsx` and `apps/web/ui/practice/TaskHelp.tsx`
- Modify:
  - `SqlTaskCard.tsx`: use `TaskHelp`, and fix the status line;
  - `ReviewSession.tsx`: choose the card by subject;
  - `PracticeView.tsx`: the empty-state copy;
  - `apps/web/app/practice/page.tsx`: load `api.css`;
  - `practice.css`.
- Tests: `apps/web/ui/practice/ApiTaskCard.test.tsx`, `SqlTaskCard.test.tsx`, `ReviewSession.test.tsx`

**Interfaces:**
- **Consumes:** Task 1's `ApiTaskContent`.
- **Produces:**
  - `TaskHelp({ hint, solution, marked, onGiveUp })`: Show hint; Show the solution, then the confirm row "This counts as not solved. Show it?" with "Show it" and "Keep trying".
  - `ApiTaskCard({ content, result, onResult })`.

- [ ] **Step 1: Write the failing tests:**
  - **ApiTaskCard:**
    - "shows the task, the request editor with its starter, and Send".
    - "shows the lesson's feedback on a wrong send without marking the card", using the starter.
    - "says a request that doesn't parse, without marking" (Review Focus 2).
    - "marks the card right when the request passes, and shows the reply".
    - "passes every API task's solution in a card", looping over `apiLessons` with `checkApiTask(..., direct, lesson.shop)` through the card's own check function (Review Focus 1).
    - "shows the shop's endpoints behind a Shop API toggle".
  - **TaskHelp:** "asks before Show the solution marks the card wrong; Keep trying marks nothing" (Review Focus 3), on both cards.
  - **SqlTaskCard:**
    - "shows Running… while a retried run is under way after a failed start";
    - "says a run pressed while Postgres starts will run when it's ready".
  - **ReviewSession:** "runs an API task card and records its mark".
  - Un-nest the two describe blocks.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/practice`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.** `ApiTaskCard` exports `checkCard(content, input)`, the check the card runs, so the solutions test uses the same path.
- [ ] **Step 4: Run** `pnpm vitest run apps/web`, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): send API task cards in the page against the lesson's shop`

### Task 3: The APIs page opens at `?task=`

**Files:**
- Create: `apps/web/ui/taskLink.ts`
- Modify: `apps/web/ui/sql/SqlLessonView.tsx` (use the helper) and `apps/web/ui/api/ApiLessonView.tsx`
- Test: `apps/web/ui/api/ApiLessonView.store.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - "opens the task a ?task= link names, even when saved progress would pick another";
  - "drops ?task= from the address";
  - "ignores a ?task= that names no task".
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/api`. Expected: FAIL (2).
- [ ] **Step 3: Implement** `takeTaskLink(tasks: { id: string }[]): number`, moved out of `SqlLessonView`, and use it on the APIs page with the `acted` guard.
- [ ] **Step 4: Run** `pnpm vitest run apps/web/ui/api apps/web/ui/sql`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(apis): ?task= opens a lesson at that task`

### Task 4: Smoke, screenshots and checks

- [ ] **Step 1: Add `api_task_cards_flow`.**
  - Solve task 1 of `/apis/what-is-an-api` by putting its solution in and sending it.
  - Open `/practice`. The first card is the task, since that lesson's step 0 has no question; check the count.
  - Send the starter (wrong, unmarked), then the solution (Solved).
  - Follow "Go to the lesson task" and see task 1.
  - Show it fails with API tasks left out of the index.
- [ ] **Step 2: Run the checks:**
  - full vitest, lint, typecheck, build and light pages;
  - the smoke flows `practice_flow`, `api_task_cards_flow`, `sql_task_cards_flow`, `api_tasks`, `api_practice_flow`, `sql_flow`, `home_start_here` and `light_pages_skip_engine`;
  - screenshots of an API card at 1440 and 390.
  - Expected: all clean.
- [ ] **Step 3: Commit** `test(e2e): solved API tasks come back as Practice cards`
