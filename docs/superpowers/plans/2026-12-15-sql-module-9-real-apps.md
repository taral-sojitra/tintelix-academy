# SQL module 9, Databases in real apps: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 44–47 (SQL injection and parameters, the N+1 query problem, Two users at once, Changing a live schema), all new, with walkthroughs. The engine gains $1 parameters, the requests scene's `each`, and a plan-node check for tasks.

**Architecture:**
- **Parameters.** `Db.query(sql, params?)` passes parameters to PGlite. `runInRollback(db, sql, after, { params })` runs a single statement with them.
- **Steps with parameters.** `SqlStep.params?: string[]` binds a step's $1…; the Query panel shows what was bound.
- **Tasks with parameters.** `SqlTask.params?: string[][]` runs the learner's statement and the solution once per parameter set and compares each run. Only a query that uses $1 matches every set; a glued or hard-coded value fails one.
- **The requests scene's `each`.** `{ kind: "requests", each?: { sql, param } }` runs the step's query, then `each.sql` once per row with that row's `param` column as $1, recording each send, capped at 50 (LLD §13).
- **Plan-node check.** `SqlTask.planHas?: string` (read tasks): once the rows match, the learner's plan must contain that node (LockRows for FOR UPDATE).
- **Two users.** The lanes show the lost update with interleaved statements outside any transaction, so nothing overlaps. FOR UPDATE's wait is drawn with `waitsFor`, played after the lock holder's COMMIT, because this database has one connection.

**Tech Stack:** TypeScript, Zod 4, PGlite 0.6 (PostgreSQL 19), React 19, Vitest, Playwright smoke.

**Spec:** docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md; LLD §13 (requests each: "runs first, then each.sql once for every row, with that row's param column as $1, and records each send. Capped at 50 sends."); HLD lessons 44–47.

## Global Constraints

- Walk rules: 6–12 steps; at least one predict and one watch-out; titles ≤ 60 characters, callouts ≤ 90, at most 3 per step. Lessons: 3–5 tasks; titles ≤ 40 characters.
- HLD 44: "A login glued from text returns every customer; a $1 parameter keeps input as plain text."
- HLD 45: "A page that asks once per order sends 1 + N queries; one join sends 1."
- HLD 46: "Both read the stock and both write it back, losing a sale; stock = stock - 1 and FOR UPDATE stop it."
- HLD 47: "Add a column nullable, fill it in batches, then require it; build indexes concurrently."
- No walk step's SQL passes a task; every starter runs and doesn't pass; every solution passes; every number in lesson text comes from a real run that no visit order can change.

## Review Focus

1. A params task answered with the value glued into the SQL, or with a constant that happens to match one set, fails on another set, and the feedback names the $1 value.
2. A query with $1 but no params, or params on two statements, gets a plain message, not a crash.
3. The requests scene with `each` over more than 50 rows stops at 50 sends and says so; `expect.requests` counts sends.
4. A two-users lanes step obeys the one-connection rule. No lane BEGINs while the other's transaction is open, and the outcome shows the lost update.
5. A FOR UPDATE task turns away a plain SELECT with the right rows (no LockRows).

---

### Task 1: Parameters
- `Db.query(sql, params?)`.
- `runInRollback` `opts.params` runs one statement through `db.query`. With $1 but no params: "This query uses $1, but nothing is sent with it." With params on more than one statement: "A query sent with parameters must be a single statement."
- `SqlStep.params`, and `runStep` passing them. The Query panel's `.walk-params` line reads "$1 = 'value'".
- `SqlTask.params` (string[][]) in `checkSqlTask`, for read and change tasks: one run per set, and the first mismatch is prefixed "With $1 = '…': ".
- `buildReplay` is unsupported for parameters ("The replay can't fill in $1 yet").

### Task 2: The requests scene's each
Schema `each: { sql, param }`; `runStep` sends up to 50; `SceneRun` requests has `capped?: true`. Requests.tsx shows the first 3 sends and "and N more", then "N requests sent" (with "stopped at 50" when capped).

### Task 3: The plan-node check
`SqlTask.planHas` (read tasks only): "The rows are right, but the query's plan has no LockRows step: nothing is locked." That message is for LockRows; other nodes get a generic one. The 25001 error for CONCURRENTLY gets plain words.

### Task 4: SQL injection and parameters (new)
Walk:
- a login query glued from text;
- the attack text returns every customer;
- the same with $1 returns none (a predict);
- the parameter is plain text, quotes and all;
- numbers as parameters;
- a LIKE search with a parameter;
- a pattern: every value from outside is a parameter.

Tasks: params runs (a login lookup, a search), plus one more.

### Task 5: The N+1 query problem (new)
Walk:
- an orders page with its customers' names;
- 1 + 60 requests through `each` (capped at 50, stated);
- a predict on the count;
- one JOIN gives 1 request;
- IN with an array parameter as the middle way;
- a watch-out on LIMIT pages still sending N+1;
- a pattern loading the rows at once.

Tasks: read tasks that return what the N+1 loop builds, in one query.

### Task 6: Two users at once (new; `transactions: true`)
Walk:
- the lost update in lanes;
- `stock = stock - 1` in one statement;
- `AND stock > 0` refusing an oversell (a predict);
- FOR UPDATE with a wait, played in turn;
- RETURNING to tell the app.

Tasks: a params change task (sell one, only if any are left), the same with RETURNING, and a FOR UPDATE read task (planHas LockRows).

### Task 7: Changing a live schema (new)
Walk:
- ALTER TABLE's lock in pg_locks;
- ADD COLUMN nullable is instant, where NOT NULL with no default is refused;
- a batch UPDATE with LIMIT;
- the rest of the batches;
- SET NOT NULL once the batches are done;
- CREATE INDEX's ShareLock, and CONCURRENTLY refused inside a transaction (true of real Postgres).

Tasks: add nullable, fill one batch, then require it.

### Task 8: Smoke, check, review, pull request stacked on #147.
