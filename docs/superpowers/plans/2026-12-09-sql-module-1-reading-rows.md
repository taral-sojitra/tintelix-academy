# SQL walkthroughs, module 1: Reading rows — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 1 opens with a walkthrough: SELECT, WHERE, ORDER BY, DISTINCT and LIMIT/OFFSET gain one, NULL is new, and LIMIT/OFFSET adds keyset paging with a cost meter on a 20,000-row table.

**Architecture:** As PR 1 (#139). Two engine features arrive because lesson 7 needs them: a lesson `setup` that the worker runs, committed, after the shop loads (and again after a restart), and a `meter` scene that reads `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` for rows read and pages touched.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13, HLD's SQL expansion (lessons 2 to 7).

## Global Constraints

- PR 1's constraints hold: real results only, 6 to 12 steps with a predict and a watch-out, titles ≤ 60, callouts ≤ 90 and at most 3.
- A lesson with a walk drops its `explain`; tasks and their checks stay as they are.
- `page_views` is built from arithmetic on the row number (LLD §13), 20,000 rows, then `ANALYZE`.
- Every number a step's text quotes comes from a query run against the shop (checked by `expect`, or by hand for bodies and summaries).

## Review Focus

1. The worker restarts after a task times out in lesson 7 → `page_views` is there again for the next step and task (Task 1 test `runs the lesson's setup again after a restart`).
2. A meter step whose query fails → the panel shows the error, not a meter of 0 (Task 1 test `meters only a query that runs`).
3. Lessons with a setup don't leak `page_views` into other lessons' checks (Task 1: content checks open their own shop for a lesson with setup).
4. DISTINCT and unordered results don't pin a first row that Postgres may return in another order (Task 4: no `expect.first` without ORDER BY).
5. The NULL lesson's tasks: a starter using `= NULL` runs and doesn't already pass (Task 3, content checks).

---

### Task 1: Lesson setup and the cost meter

**Files:** `packages/schema/src/sql.ts` (+test), `packages/sql/src/walk.ts` (+test), `apps/web/ui/sql/sql.worker.ts`, `client.ts` (+test), `SqlLessonView.tsx`, new `CostMeter.tsx`, `StepPanels.tsx`, `Walkthrough.test.tsx`, `sql.css`, `content/sql/sql.content.test.ts`.

**Interfaces — Produces:** `SqlLesson.setup?: string`; `SqlScene` gains `{ kind: "meter" }`; `expect.read?: number`; `SceneRun` gains `{ kind: "meter"; rowsRead: number; pages: number; returned: number }`; worker `warm` takes `setup`; `SqlClient.setSetup(sql: string)`; `CostMeter({ scene })`.

- [ ] Tests: schema accepts `setup` and a meter scene, and a meter step needs `expect.read`; `runStep` meters `ORDER BY id LIMIT 10 OFFSET 10000` on `page_views` as 10,010 rows read and keyset `WHERE id > 10000` as 10; `meters only a query that runs`; client sends `setup` with `warm`, and `runs the lesson's setup again after a restart`; the Database panel shows the meter's rows read, pages and returned rows; content checks run a lesson's setup in its own shop and compare `expect.read`.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(sql): lesson setup and a cost meter for walkthrough steps`.

### Task 2: SELECT and WHERE walkthroughs

Walks as listed in the PR's lesson notes (7 and 8 steps); drop `explain`. Content checks → PASS. Commit `feat(sql): walkthroughs for SELECT and WHERE`.

### Task 3: NULL, a new lesson

`content/sql/null/lesson.ts`: 7-step walk, 3 tasks (`no-coupon`, `not-delhi`, `fill-city`), syntax, mistake, cheatsheet; register in `content/index.ts`. Content checks → PASS. Commit `feat(sql): lesson 4, NULL`.

### Task 4: ORDER BY and DISTINCT walkthroughs

Walks (8 and 7 steps); drop `explain`. Content checks → PASS. Commit `feat(sql): walkthroughs for ORDER BY and DISTINCT`.

### Task 5: LIMIT, OFFSET and keyset paging

Topic becomes "LIMIT, OFFSET and keyset paging"; `setup` builds `page_views`; 7-step walk with two meter steps; a fifth task on keyset paging. Content checks → PASS. Commit `feat(sql): keyset paging and a walkthrough for LIMIT and OFFSET`.

### Task 6: Smoke, check, review, pull request

`SQL_LESSONS` gains `null`; a smoke flow steps through LIMIT/OFFSET's meter steps; `pnpm check`; final review; PR stacked on #139.
