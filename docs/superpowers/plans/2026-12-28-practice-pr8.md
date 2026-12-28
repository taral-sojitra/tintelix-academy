# Practice PR 8 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 84 Practice questions for SQL's first five modules, and clear PR 7's cheap deferred minors.

**Architecture:** Questions are TypeScript content files in `content/practice/sql/`, checked by the content tests. SQL number questions are pinned to a figure the walkthrough step checks against the database, through the same `WALK_FIGURES` table as APIs and Linux.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, idb, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-28-practice-pr8-design.md`

## Global Constraints

- 3 questions per SQL lesson on 3 different walkthrough steps. Choice, tradeoff and order in every module. Number questions only on a figure a step checks.
- No question repeats a step's prediction or a task, or gives away a task's answer.
- Option length rules hold in every covered module. Plain English, no em dashes.
- Home and the top bar load no lesson content.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **A number question whose margin accepts the mistake it tests.** On a small row count, 25% is under one row; on a sum, a slip such as forgetting NULLs may land inside it. Tested in Task 1: every SQL number question has slips, checked against the margin.
2. **A question that depends on a data change from an earlier step.** A `change` stays for every later step, so a count read after it differs from the starting data. Checked by the content-check pass in Task 7.
3. **A SQL question offered before its step is read.** Tested in Task 2 by `sql_practice_flow`.
4. **Site order** with SQL between Microservices and DSA. Tested by the existing subject-order test once Task 2 adds questions.
5. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 7.

---

### Task 1: PR 7's leftovers, and rules for SQL questions

**Files:**
- `content/practice/practice.content.test.ts`
- `apps/web/ui/dsa/{DsaLessonView.tsx,DsaLessonView.predict.test.tsx}`
- `apps/web/ui/api/{ApiLessonView.tsx,ApiLessonView.store.test.tsx}`
- `apps/web/ui/shell/{ShellLessonView.tsx,ShellLessonView.store.test.tsx}`

**Interfaces:**
- Produces:
  - `WALK_FIGURES` entries for SQL as `{ step: string; rows?: true; first?: number; requests?: true; read?: true }`. The figure is `expect.rows`, `expect.first[first]`, `expect.requests` or `expect.read` of that step in `sqlLessons`.
  - `SLIP_CHECKED` gains `"sql"`.
  - `COVERED.sql: string[]`.

- [ ] **Step 1: Write the failing tests.**
  - DSA: "plays again from the start when Replay is pressed the moment the last move appears" (`DsaLessonView.predict.test.tsx`).
  - The figure test reads SQL figures.
  - The word-for-word check covers `sqlLessons`.
- [ ] **Step 2: Run** the DSA test. Expected: FAIL (left paused on move 1).
- [ ] **Step 3: Implement.**
  - `answeredCount` becomes `playRequests`, bumped by an answer and by Replay.
  - Comments on the API and shell saved-place lines.
  - The race tests spin microtasks until `getProgress` has been called (bounded at 50).
- [ ] **Step 4: Run** the DSA, API, shell and content tests, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 7's leftovers; rules for SQL questions`

### Task 2: Reading rows (7 lessons, 21 questions)

**Files:**
- Create `content/practice/sql/{app-and-database,select,where,null,order-by,distinct,limit-offset}.ts`.
- Modify `content/practice/index.ts` (after Microservices). `COVERED.sql` gains "Reading rows".
- Add `sql_practice_flow` to `apps/web/e2e/lesson_smoke.py`: Practice has no cards before the lesson's first question step, and offers exactly that step's question once it's reached.

Same steps as the earlier content tasks: RED coverage test, render the walkthroughs, write the questions, GREEN, lint, typecheck, smoke `sql_practice_flow`. Commit `feat(content): Practice questions for SQL Reading rows`.

### Task 3: Summarising (6 lessons, 18 questions)

The files are `aggregates`, `group-by`, `having`, `case-when`, `dates` and `query-order`. Same shape. Commit `feat(content): Practice questions for SQL Summarising`.

### Task 4: Combining tables (5 lessons, 15 questions)

The files are `inner-join`, `left-join`, `left-join-where`, `other-joins` and `row-explosion`. Same shape.

### Task 5: Subqueries and sets (5 lessons, 15 questions)

The files are `subqueries`, `correlated-exists`, `cte`, `recursive-cte` and `set-operations`. Same shape.

### Task 6: Window functions (5 lessons, 15 questions)

The files are `window-basics`, `row-number`, `rank`, `running-totals` and `lag-lead`. Same shape.

### Task 7: Content check, smoke and checks

- [ ] **Step 1:** Run the content-check pass with a fresh reviewer, then fix what it finds. Each lesson slip gets a test that fails first.
- [ ] **Step 2: Run the checks.**
  - full vitest, lint, typecheck
  - `pnpm build` in apps/web (content tests then `next build`), plus the light-page script
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `walk_reached_waits`, `sql_practice_flow`, `linux_practice_flow`, `api_practice_flow`, `sql_walkthrough`, `sql_lessons` and `walk_saved_sql_linux`
  - screenshots of a SQL card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for SQL`
