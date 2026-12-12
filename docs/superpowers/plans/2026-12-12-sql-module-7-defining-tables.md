# SQL module 7, Defining tables: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give module 7's six lessons their walkthroughs. CREATE TABLE is extended, Constraints and Foreign keys and cascades are new, and ALTER TABLE, DROP TABLE and TRUNCATE get walks. Each lesson's tasks check what a table does, not how its rules are spelled.

**Architecture:** This reuses the module 1–6 engine: `runStep`, data-change steps, the App panel, and the content checks. One new verify helper, `probeWrites(probes)`, runs labelled test writes after the learner's statement. Each write runs inside a plpgsql sub-block, so a refused write is recorded and doesn't stop the rest. It records how each write came out: done, refused (not null / unique / check / foreign key), or the value a SELECT reads. The learner's run and the solution's run must match. So `BETWEEN 1 AND 90` and `>= 1 AND <= 90` both pass, and a missing rule fails with the test write it let through.

**Tech Stack:** TypeScript, Zod 4, PGlite 0.6 (PostgreSQL 17; plpgsql DO blocks work), Vitest, Playwright smoke.

**Spec:** docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md; LLD §13; HLD "SQL expansion", lessons 34–39.

## Global Constraints

- Walk rules: 6–12 steps; at least one predict and one watch-out; titles ≤ 60 characters, callouts ≤ 90, at most 3 per step.
- Lessons: 3–5 tasks; title ≤ 40 characters; every number in lesson text is checked against a real run.
- No walk step's SQL passes a task in its lesson. Every starter runs and doesn't pass; every solution passes.
- HLD lesson 34: "Columns get types, and the steps show why money is numeric, not a float, and dates are date, not text."
- HLD lesson 35: "NOT NULL, UNIQUE, CHECK and DEFAULT each reject a bad insert, with the plain-English error."
- HLD lesson 36: "An order can't point at a missing customer; deleting a customer is blocked, cascades, or sets NULL."
- HLD lessons 37–39: ALTER (a new column on every row, filled with its default or NULL), DROP (the table, its rows and its indexes disappear), TRUNCATE (every row goes at once while the table stays).

## Review Focus

1. A probe task whose learner names the table differently, or leaves it out: every probe reads "no table", and the feedback names the test writes. No crash.
2. Two equivalent CHECKs (`BETWEEN` against `>=`/`<=`, `> 0` against `>= 1` on an integer) both pass; a CHECK that lets one probe through fails.
3. ALTER … ADD CHECK that the existing rows break: the plain error says the rows already there break it. It must not blame a value the learner wrote.
4. A cascade or SET NULL probe reads its effect (count of reviews, the review's customer_id) after the DELETE, so CASCADE against SET NULL against RESTRICT can't be confused.
5. The walk's DDL `change` steps (CREATE TABLE in a prelude) leave the shared shop untouched, and later steps see the table.

---

### Task 1: probeWrites, probe feedback, and the existing-rows CHECK error

**Files:** packages/sql/src/tables.ts, tables.test.ts (or check.test.ts), check.ts, errors.ts, errors.test.ts; packages/sql/src/index.ts export.

- `probeWrites(probes: { label: string; sql: string }[]): string`. A verify query that returns `(probe, outcome)` in order. For a SELECT, the outcome is its first value as text, or `NULL`. For any other statement it is `done`, or `refused: not null|unique|check|foreign key`, `no table`, or `error <SQLSTATE>`.
- check.ts: a probe result's feedback counts "test writes": "After your statement, N test writes don't come out the way they should." The missing and extra rows name the probes.
- errors.ts: 23514 with "is violated by some row" gives "Some rows already in T break that rule, so it can't be added. Find them with a SELECT and fix them first."
- Tests: equivalent CHECKs both pass; a missing CHECK fails with the probe named; a missing table gives "no table"; a refused write leaves later probes running; the new 23514 wording.

### Task 2: CREATE TABLE walk, typed tasks

Walk:
- float against numeric (0.1 + 0.2);
- text dates sorting wrong against date;
- CREATE TABLE in a data-change step;
- serial ids;
- NOT NULL refusing a row;
- a predict.

Tasks: columns, a typed table (numeric money, date), rules (PRIMARY KEY, NOT NULL), fill-it. The CHECK and foreign-key tasks move to lessons 35 and 36.

### Task 3: Constraints, new lesson

Walk:
- coupons with NOT NULL, UNIQUE, CHECK and DEFAULT, built in a data-change step;
- one refused insert per rule;
- a predict on DEFAULT;
- an explicit NULL isn't the default;
- ADD CHECK refused by existing rows;
- a pattern that finds the rows first.

Tasks (probes): percent rule (CHECK), unique title, default active, stock rule on products.

### Task 4: Foreign keys and cascades, new lesson

Walk:
- orders → customers;
- an order for a missing customer is refused;
- deleting a customer who has orders is blocked;
- reviews with ON DELETE CASCADE (a predict on what's left);
- ON DELETE SET NULL;
- a pattern that finds orphans before adding a link.

Tasks (probes): link reviews to products, cascade, set null.

### Task 5: ALTER, DROP, TRUNCATE walks

Each walk meets the rules above, and the content checks pass.

### Task 6: Smoke, check, review, pull request stacked on #145.
