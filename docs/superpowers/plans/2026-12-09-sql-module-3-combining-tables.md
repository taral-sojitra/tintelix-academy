# SQL walkthroughs, module 3: Combining tables — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 3 opens with a walkthrough. INNER JOIN and LEFT JOIN gain one; "The WHERE that undoes a LEFT JOIN", "RIGHT, FULL, CROSS and self joins" and "Joins that multiply rows" are new.

**Architecture:** As modules 1 and 2. One engine feature arrives because lessons 16 and 18 are its first users: the **rewind** scene (LLD §13). A rewind step names an earlier step; `runStep` runs that step's query again on the same data, and the panels show both results with the rows that came back or went marked.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13, HLD's SQL expansion (lessons 14 to 18).

## Global Constraints

- Earlier modules' constraints hold: real results only; 6 to 12 steps with a predict and a watch-out; titles ≤ 60; callouts ≤ 90 and at most 3; every step with sql has `expect.rows` or `expect.error`; no `expect.first` without an ORDER BY that fixes it; no walk step passes one of its lesson's tasks (content check).
- A lesson has 3 to 5 tasks.
- A rewind's two runs return different results (LLD §13 content check); its `of` names an earlier step that has sql.

## Review Focus

1. A rewind whose earlier query fails, or whose two results have different columns → the panel says what happened and marks nothing; no crash (Task 1 tests `rewinds a query that failed` and `marks nothing when the columns differ`).
2. Repeated rows (a multiset) → marks count duplicates, so two identical rows against one marks exactly one as new (Task 1 test `marks one of two repeated rows`).
3. The other-joins lesson's `warehouses` setup → other lessons never see it (own shop in content checks; one worker per page).
4. A LEFT JOIN's NULL-filled rows in `expect.first` and callouts → rows pinned by an ORDER BY with a unique key.
5. A rewind step that is also a predict would show the earlier result before the answer → the Database panel shows the cover while the prediction is open (Task 1 test).

---

### Task 1: The rewind scene

**Files:** `packages/schema/src/sql.ts` (+test), `packages/sql/src/walk.ts` (+test), new `apps/web/ui/sql/Rewind.tsx`, `StepPanels.tsx`, `Walkthrough.test.tsx`, `sql.css`, `content/sql/sql.content.test.ts`.

**Interfaces — Produces:** `SqlScene` gains `{ kind: "rewind"; of: string }`; `SceneRun` gains `{ kind: "rewind"; of: string; title: string; before: RunOutcome; beforeMarks: Mark[]; afterMarks: Mark[] }` (marks are "gone"/"new"/"plain", empty when either run failed or the columns differ); `Rewind({ scene })`.

- [ ] Tests: schema accepts a rewind naming an earlier step with sql and rejects one naming itself, a later step, an unknown id or a concept step; `runStep` returns the earlier result and marks (`rewinds a query that failed`, `marks nothing when the columns differ`, `marks one of two repeated rows`); the Database panel shows the earlier step's title, its result with gone rows marked, and a line counting rows that came back and went; the Result table marks new rows; a covered prediction hides the rewind; content checks fail a rewind whose runs agree.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(sql): a rewind scene that replays an earlier step's query beside the fix`.

### Task 2: INNER JOIN and LEFT JOIN walkthroughs

INNER JOIN, 7 steps (keys across tables, a join, a 60-row predict, the ambiguous-column error, join plus WHERE, the wrong ON that still runs, three tables). LEFT JOIN, 6 steps (65 rows predicted, who never ordered, count(*) counting a NULL row, coalesce for 0, latest order per customer). LEFT JOIN's `on-not-where` task moves to lesson 16, which teaches it. Content checks → PASS. Commit `feat(sql): walkthroughs for INNER JOIN and LEFT JOIN`.

### Task 3: The WHERE that undoes a LEFT JOIN, a new lesson

7 steps on cancelled orders: the plain LEFT JOIN, the WHERE predict (12 rows, not 22), the rewind into ON, the same trap in a count and its rewind, IS NULL as the test that belongs in WHERE. Tasks: `on-not-where` (moved), `delivered-count`, `no-cancellations`. Commit `feat(sql): lesson 16, the WHERE that undoes a LEFT JOIN`.

### Task 4: RIGHT, FULL, CROSS and self joins, a new lesson

`setup` adds `warehouses (city)` with Ahmedabad, Mumbai, Delhi and Jaipur. 7 steps: RIGHT as LEFT flipped, a FULL JOIN predict (21 rows), CROSS JOIN as a stock sheet, the comma that crosses by accident (1,200 rows), a self join for managers, and its LEFT form that keeps the founder. 4 tasks. Commit `feat(sql): lesson 17, RIGHT, FULL, CROSS and self joins`.

### Task 5: Joins that multiply rows, a new lesson

7 steps: one order's four lines, a 150-row predict, revenue tripled to ₹9,49,630, the rewind to summing the lines (₹3,11,297), counts inflated and count(DISTINCT), and summarising lines per order before the join. 3 tasks. Commit `feat(sql): lesson 18, joins that multiply rows`.

### Task 6: Smoke, check, review, pull request

`SQL_LESSONS` gains the three lessons; a `sql_rewind` smoke flow steps to lesson 16's rewind and reads the marks; `pnpm check`; final review; PR stacked on #141.
