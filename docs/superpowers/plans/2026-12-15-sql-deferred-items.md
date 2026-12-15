# SQL deferred items (modules 1–10): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Clear the minor findings deferred in SQL PRs #139–#149, each fixed with a test that fails first, or recorded as a ruling when it should stay as it is.

**Architecture:** No new subsystems. Checker rules live in packages/sql/src/check.ts, plain words in errors.ts, verify helpers in tables.ts, the walk engine in walk.ts/frames.ts/plan.ts, the schema in packages/schema/src/sql.ts, UI in apps/web/ui/sql. One new task field: `SqlTask.requires?: { sql: string; why: string }`, a pattern the learner's SQL (code only, strings and comments blanked) must contain once the rows are right, with the sentence that says why.

**Spec:** docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md; the deferred lists in the PR bodies of #139–#149.

## Global Constraints

- Every number in lesson text comes from a real run; every fix that changes behaviour has a test that failed first.
- Walk rules and task rules as in modules 1–10.

## Review Focus

1. `requires` turns away right rows without the asked-for construct and still passes every equivalent spelling of it.
2. A returns task answered with INSERT then a separate SELECT is turned away; INSERT … RETURNING passes.
3. splitStatements reads `E'\''` as one string, so `SELECT E'\''; COMMIT;` is two statements and the COMMIT is caught.
4. planTree shows Left/Anti/Semi joins and every condition without changing the labels existing smoke and tests read.
5. Phones open a rewind step on the Database tab.

---

### Task 1: Checkers and feedback
- `requires` (schema + check): pune-by-in needs `IN (SELECT`; the upsert tasks need `ON CONFLICT`.
- A returns task's statement must be one statement.
- long-gaps: a threshold where `>` and `>=` differ.
- 42P20 names the clause Postgres names (WHERE or HAVING).
- Probe outcomes: 23001 reads "refused: foreign key", 21000 "error: more than one row"; a WITH probe that only reads is read as a SELECT.
- FeedbackCard labels probe rows "Should come out" / "Came out".
- 23514 "is violated by some row" mentions a new column's default.
- usesIndex turns away a statement that sets enable_* planner settings.
- Parameters: '%$1%' hint; 42P18 and 08P01 plain words; the $1 value quoted as code.
- sql-injection orders-of: a second customer with orders.
- rowsAndKind carries relation_name; views hints stop giving the answer.

### Task 2: Lesson text
- Lesson 1's summary counts the cards the panel shows; the boot error doesn't say Reload beside Try again.
- GROUP BY's opening step and "buckets"; running-totals ties up front; sum(sum(total)) explained; the ANALYZE command vs EXPLAIN's option; names can't be $1.
- Normalization gains a read task finding drift (an older drifted export in setup).
- The seed comment says what still moves page counts.

### Task 3: Engine and UI
- Phone tabs follow the ARIA tab pattern (arrow keys, aria-controls, roving tabindex); rewind steps open on Database.
- Schema: a step's `change` holds no transaction control; a plan scene needs `expect.plan`.
- walk.ts reuses compare.ts's row key.
- frames: specific reasons for WITH RECURSIVE, INTERSECT and EXCEPT; BEYOND_REPLAY asserts the reason is an expected one.
- splitStatements reads E'' strings.
- planTree: join type, "on x" for CTE/Function/Subquery scans, every condition.
- Parameters reach EXPLAIN for planHas and usesIndex.
- Tests: rewind callouts, the float predict's answer index, run.test's after assertion, the transactions lane step's unused tables, sql_report's timezone.

### Task 4: Check, review, PR
- `pnpm check`; smoke for SQL; fresh review; one fix pass; PR to main.
