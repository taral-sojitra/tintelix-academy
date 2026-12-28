# Practice PR 9 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 69 Practice questions for SQL's last five modules, mark SQL complete, and clear PR 8's two deferred minors.

**Architecture:** Questions are TypeScript content files in `content/practice/sql/`, checked by the content tests. SQL number questions are pinned to a checked figure through `WALK_FIGURES`, as in PR 8.

**Tech Stack:** TypeScript, Zod, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-28-practice-pr9-design.md`

## Global Constraints

- 3 questions per SQL lesson on 3 different walkthrough steps; choice, tradeoff and order in every module; number questions only on a figure a step checks.
- No question repeats a step's prediction or a task, or gives away a task's answer.
- Option length rules hold. Plain English, no em dashes.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **A count read after a data change.** INSERT, UPDATE and DELETE steps keep their change for every later step. Checked by the content-check pass in Task 7.
2. **A number question whose margin accepts a likely slip**, such as 20,000 read against 1, or 1 + N queries against N. Tested by the slip lists in Tasks 2 to 6.
3. **A "rows read" figure on a step with no meter.** Tested in Task 1.
4. **SQL complete:** every SQL lesson has 3 questions. Tested once Task 6 adds "sql" to `COMPLETE`.
5. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 7.

---

### Task 1: PR 8's leftovers

**Files:** `content/practice/practice.content.test.ts`, `content/practice/sql/having.ts`

- [ ] **Step 1: Write the failing tests.**
  - In the figure test, a `read` figure needs `sql.scene?.kind === "meter"`. Shown to bite by a probe question on a step with no meter.
  - "hav-dupes queries an imagined table": its options name `accounts`, not `customers`.
- [ ] **Step 2: Run** `pnpm vitest run content/practice`. Expected: FAIL (the probe, and hav-dupes).
- [ ] **Step 3: Implement:** the meter rule, and hav-dupes on `accounts`. Remove the probe.
- [ ] **Step 4: Run** the same, plus lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 8's leftovers`

### Task 2: Changing data (5 lessons, 15 questions)

The files are `insert`, `update`, `delete`, `upsert` and `transactions`; lesson `sql-delete` uses `delete.ts`. `COVERED.sql` gains "Changing data".

Same steps as PR 8's content tasks: RED coverage test, render the walkthroughs, write the questions, GREEN, lint and typecheck. Commit `feat(content): Practice questions for SQL Changing data`.

### Task 3: Defining tables (6 lessons, 18 questions)

The files are `create-table`, `constraints`, `foreign-keys`, `alter-table`, `drop-table` and `truncate`. Same shape.

### Task 4: Indexes and performance (4 lessons, 12 questions)

The files are `create-index`, `query-plan`, `composite-index` and `index-cost`. Same shape.

### Task 5: Databases in real apps (4 lessons, 12 questions)

The files are `sql-injection`, `n-plus-one`, `two-users` and `live-schema`. Same shape.

### Task 6: Designing tables (4 lessons, 12 questions), and SQL complete

The files are `normalization`, `many-to-many`, `choosing-keys` and `views`. `COVERED.sql` names all 10 modules, and `COMPLETE` gains "sql". Same shape.

### Task 7: Content check, smoke and checks

- [ ] **Step 1:** Run the content check with two fresh reviewers (Changing data and Defining tables; then the rest), then fix what they find. Each lesson slip gets a test that fails first.
- [ ] **Step 2: Run the checks.**
  - full vitest, lint, typecheck
  - `pnpm build` in apps/web, plus the light-page script
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `walk_reached_waits`, `sql_practice_flow`, `sql_walkthrough` and `sql_lessons`
  - screenshots of a SQL card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for SQL part 2`
