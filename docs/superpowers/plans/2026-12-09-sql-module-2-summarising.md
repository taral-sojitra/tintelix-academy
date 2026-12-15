# SQL walkthroughs, module 2: Summarising — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 2 opens with a walkthrough. COUNT/SUM/AVG, GROUP BY, HAVING and CASE WHEN gain one; CASE WHEN adds pivoting (statuses as columns, with SUM(CASE …) and FILTER); "Working with dates" and "The order a query runs in" are new.

**Architecture:** As PR 1 (#139) and module 1 (#140). One engine feature arrives because its first users are here: the App panel's `report` kind, a bar per row (LLD §13 AppView). The dates lesson uses module 1's `setup` to give orders a `placed_at timestamptz`, so a BETWEEN can miss the last day.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13, HLD's SQL expansion (lessons 8 to 13).

## Global Constraints

- PR 1's constraints hold: real results only, 6 to 12 steps with a predict and a watch-out, titles ≤ 60, callouts ≤ 90 and at most 3, every step with sql has `expect.rows` or `expect.error`.
- A lesson with a walk drops its `explain`; a lesson has 3 to 5 tasks, and their checks stay as they are unless a ruling says otherwise.
- A walk step never runs a task's exact solution.
- No `expect.first` on a result whose order Postgres doesn't fix (no ORDER BY, or ties in the sort key).
- Every number in a body or summary comes from a query run against the shop.

## Review Focus

1. A report whose amounts include NULL, 0 or a negative number → bars stay between 0 and 100% and the value shows NULL; no NaN widths (Task 1 test `report bars never go below 0 or past the widest`).
2. `placed_at` shows the same clock time in a browser outside UTC → stored with `AT TIME ZONE 'UTC'`, and the smoke flow reads 14:54 from the page (Task 4, Task 6 smoke).
3. The dates lesson's setup alters `orders`; other lessons' checks never see `placed_at` (content checks open a separate shop for a lesson with setup; one worker per lesson page).
4. GROUP BY results come back in hash order → no step pins a first row without ORDER BY (Task 2–5 content checks).
5. FILTER gives NULL where SUM(CASE … ELSE 0) gives 0 → the pivot task counts rows, where both forms agree, so either is accepted (Task 3 test: both answers pass).

---

### Task 1: The report view

**Files:** `packages/schema/src/sql.ts` (+test), `apps/web/ui/sql/AppScreen.tsx` (+`AppScreen.test.tsx`), `sql.css`.

**Interfaces — Produces:** `AppView.kind` gains `"report"`; `AppView.unit?: "rupees" | "number"` (default rupees; how `amount` prints in every kind).

- [ ] Tests: schema accepts a report view with `unit: "number"`; a report draws one bar per row, the widest amount at 100% and half of it at 50%; `unit: "number"` prints 32, not ₹32; a NULL amount prints NULL with no bar; a negative amount draws no bar; all-zero amounts draw empty bars, not NaN; more than 12 rows end with "and N more".
- [ ] Run → FAIL; implement; run → PASS; commit `feat(sql): a report view for the App panel, a bar per row`.

### Task 2: COUNT/SUM/AVG and GROUP BY walkthroughs

Walks of 8 and 7 steps; drop `explain`. Aggregates: count, sum and avg after WHERE, count(city) predict, an empty set's sum is NULL, count(DISTINCT), min and max, and the watch-out that a plain column next to count(*) errors. GROUP BY: report of orders per status, a predict on 15 groups from 20 customers, the must-be-grouped error, NULLs sharing a bucket, WHERE before grouping, two-column groups. Content checks → PASS. Commit `feat(sql): walkthroughs for COUNT, SUM, AVG and GROUP BY`.

### Task 3: HAVING and CASE WHEN (with pivoting)

HAVING: 7 steps (≥ 5 orders, the aggregate-in-WHERE error, a WHERE-plus-HAVING predict at ₹25,000, the alias error, categories, a duplicate finder). CASE WHEN: 8 steps ending in statuses as columns with SUM(CASE …), then FILTER, its NULL for an empty month, and coalesce. Task `place` becomes `status-columns` (delivered and cancelled counts per customer); a test checks that the FILTER and SUM(CASE …) answers both pass. Cheatsheet gains "Statuses as columns". Content checks → PASS. Commit `feat(sql): walkthroughs for HAVING and CASE WHEN; pivot statuses into columns`.

### Task 4: Working with dates, a new lesson

`content/sql/dates/lesson.ts`: `setup` adds `placed_at timestamptz` to orders (`(ordered_at + make_interval(…)) AT TIME ZONE 'UTC'`); 8-step walk (date vs timestamp, date_trunc report, the BETWEEN predict that counts 6 of March's 7, the half-open range, an interval back from a fixed "today", days since a customer's last order); 4 tasks (`march`, `monthly-sales`, `recent`, `lapsed`); register after `case-when`. Content checks → PASS. Commit `feat(sql): lesson 12, working with dates`.

### Task 5: The order a query runs in, a new lesson

`content/sql/query-order/lesson.ts`: 7-step walk (run order, a full query replayed, the WHERE-alias error, repeating the expression, a sort-or-cut predict, the DISTINCT/ORDER BY error, a subquery that names it first); 4 tasks (`big-after-discount`, `first-signup`, `having-name`, `top-status`); register after `dates`. Content checks → PASS. Commit `feat(sql): lesson 13, the order a query runs in`.

### Task 6: Smoke, check, review, pull request

`SQL_LESSONS` gains `dates` and `query-order`; a `sql_report` smoke flow opens GROUP BY's walk and reads the report's bars, then the dates lesson and reads 14:54 for order 18; `pnpm check`; final review; PR stacked on #140.
