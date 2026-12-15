# SQL walkthroughs, module 4: Subqueries and sets — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 4 opens with a walkthrough. WITH (CTE) gains one; Subqueries, Correlated subqueries and EXISTS, Recursive CTEs, and UNION, INTERSECT and EXCEPT are new.

**Architecture:** As modules 1–3. The replay can't take apart a subquery in FROM, UNION or WITH RECURSIVE, so for those steps the Database panel today shows only "The replay can't follow … yet". The LLD says the panel shows a step's tables by default; this module's one engine change does that: when the replay is unsupported, `runStep` adds a snapshot of the step's `tables`, and the panel shows the reason above them.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13, HLD's SQL expansion (lessons 19 to 23).

## Global Constraints

- Earlier modules' constraints hold: real results only; 6 to 12 steps with a predict and a watch-out; titles ≤ 60; callouts ≤ 90 and at most 3; every step with sql has `expect.rows` or `expect.error`; no `expect.first` without an ORDER BY that fixes it; no walk step passes one of its lesson's tasks; a rewind's runs differ.
- A lesson has 3 to 5 tasks.
- No step may run a query that doesn't finish: content checks have no timeout.

## Review Focus

1. A step whose replay is unsupported and that lists no tables → the panel shows the reason line alone, as before (Task 1 test).
2. NOT IN against a list holding NULL returns nothing → the lesson's text says why, and its NOT EXISTS fix is a rewind whose runs differ (Task 3).
3. A recursive CTE without its anchor's WHERE starts from every person → rows repeat; counts in the text come from the real run (Task 4).
4. Set operations need matching columns → the error step quotes the plain error the panel shows (Task 5).
5. Task checkers accept the equivalent forms each lesson teaches side by side (IN or EXISTS, subquery or CTE, UNION or a WHERE with OR) and reject the near misses the lesson warns about (Tasks 2–5 checker tests).

---

### Task 1: Tables beside an unsupported replay

**Files:** `packages/sql/src/walk.ts` (+test), `apps/web/ui/sql/StepPanels.tsx`, `Walkthrough.test.tsx`.

- [ ] Tests: `runStep` gives a step whose replay is unsupported a snapshot of its `tables`, and none when it lists no tables; the Database panel shows the reason, then the tables. Run → FAIL; implement; run → PASS; commit `feat(sql): show a step's tables when the replay can't follow its query`.

### Task 2: Subqueries, a new lesson

7 steps: the average as a value, the above-average predict, the one-row error, a list for IN, a table in FROM (average spend per customer), a subquery in SELECT. 4 tasks. Commit `feat(sql): lesson 19, subqueries`.

### Task 3: Correlated subqueries and EXISTS, a new lesson

7 steps: a count per customer from a correlated subquery (0s included), EXISTS, a NOT EXISTS predict, NOT IN tripping on staff's NULL manager_id, its NOT EXISTS rewind, latest order per customer. 4 tasks. Commit `feat(sql): lesson 20, correlated subqueries and EXISTS`.

### Task 4: WITH walkthrough and Recursive CTEs

CTE: 7 steps (a named step, a 15-row predict, the step that doesn't outlive its query, steps that read earlier steps, joining a step, summarise-then-LEFT-JOIN); `buildsOn` gains subqueries. Recursive CTEs: 7 steps (the anchor, the org chart, a levels predict, the anchor without WHERE, paths, a month calendar). 3 tasks. Commits `feat(sql): a walkthrough for WITH` and `feat(sql): lesson 22, recursive CTEs`.

### Task 5: UNION, INTERSECT and EXCEPT, a new lesson

7 steps over customers who ordered in Q1 and Q2: UNION, a UNION ALL predict, INTERSECT, EXCEPT, the column-count error, a contact list from two tables. 3 tasks. Commit `feat(sql): lesson 23, UNION, INTERSECT and EXCEPT`.

### Task 6: Smoke, check, review, pull request

`SQL_LESSONS` gains the four lessons; `pnpm check`; final review; PR stacked on #142.
