# SQL module 8, Indexes and performance: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 40–43 (CREATE INDEX extended; Reading a query plan, Composite indexes and What an index costs are new) get walkthroughs, using a new plan scene and a fixed cost meter. Their tasks are checked by what the plan does, not by how the index is spelled.

**Architecture:**
- **Plan scene.** `{ kind: "plan", analyze }` runs EXPLAIN (FORMAT JSON), with ANALYZE and BUFFERS when `analyze` is true, after the step's prelude, inside a rollback. `planTree(json)` (packages/sql/src/plan.ts) maps the JSON to a `PlanTreeNode` tree. The panel draws it the way EXPLAIN prints it: the root on top, children indented. Each node gets a badge with the order it runs in, counting from the bottom up.
- **Shared EXPLAIN helper.** The meter and the plan share one helper, which runs every earlier statement of a multi-statement step first.
- **Plan checks for tasks:**
  - `planShape(sql)` is a verify query. It reports, for a fixed query, whether the plan reads a whole table, uses an index and sorts.
  - `usesIndex` on a read task explains the learner's own query once its rows are right, and turns away a plan that reads a whole table.
- **Shared table.** All four lessons use the 20,000-row page_views table, through a shared `PAGE_VIEWS` setup.

**Tech Stack:** TypeScript, Zod 4, PGlite 0.6, React 19, Vitest, Playwright smoke.

**Spec:** docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md; LLD §13 (Scene plan, expect.plan, "a plan contains expect.plan"); HLD lessons 40–43; the deferred module 1 meter minors.

## Global Constraints

- Walk rules: 6–12 steps; at least one predict and one watch-out; titles ≤ 60 characters, callouts ≤ 90, at most 3 per step. Lessons: 3–5 tasks; titles ≤ 40 characters.
- LLD: "plan: runs EXPLAIN (FORMAT JSON), with ANALYZE, BUFFERS when analyze is true. planTree(json) in plan.ts maps Postgres's JSON to PlanNode."
- LLD meter: "Rows read is the actual rows plus rows removed by a filter, summed over scan nodes; pages are shared hit blocks plus shared read blocks."
- HLD 40: "A scan reads all 20,000 page views; a B-tree finds the row in about 3 page reads". HLD 41: "EXPLAIN draws the plan as a tree read from the bottom up; EXPLAIN ANALYZE adds the actual rows beside the estimate". HLD 42: "An index on (user, day) serves user alone and user with day, but not day alone". HLD 43: "Every insert updates every index; an index the planner skips because the column is wrapped in a function".
- No walk step's SQL passes a task in its lesson; every starter runs and doesn't pass; every solution passes; every number in lesson text comes from a real run.

## Review Focus

1. A bitmap scan, or a CTE read twice, counts each row it reads once: only nodes that read a table count (they have a Relation Name).
2. A meter or plan step with two statements (CREATE INDEX …; SELECT …) measures the last one, with the first already run.
3. A meter or plan step with a predict covers its numbers until the prediction is answered.
4. A plan task answered with an equivalent index (another name, another column order where both serve the query, DESC) passes; an index that doesn't serve the query fails.
5. A usesIndex task whose learner wraps the column in a function gets the right rows and is still turned away, with a plain message naming the table read in full.

---

### Task 1: Meter fixes
- `cost()` counts only scan nodes with a Relation Name, so neither a Bitmap Index Scan nor a CTE Scan double-counts.
- A shared `explainLast(db, prelude, sql, analyze)` runs all but the last statement first.
- `CostMeter` reads "1 row read".
- StepPanels covers the meter when `covered`.
- Tests: walk.test (bitmap, CTE, two statements), Walkthrough.test (cover, "1 row").

### Task 2: Plan scene
- Schema: Scene `{ kind: "plan"; analyze: boolean }`, plus `expect.plan`, which needs a plan scene.
- plan.ts: `planTree(json): PlanTreeNode` with `{ type, label, detail?, est, actual?, loops?, removed?, children }`. The label reads "Seq Scan on orders o", "Index Scan using i on t", or "Delete on t".
- `runStep` sets `scene: { kind: "plan", analyze, root }`.
- PlanTree.tsx draws it, with a note to read it from the bottom up. It is covered until a predict is answered.
- The content check: the plan contains `expect.plan`.
- Tests: plan.test, walk.test, Walkthrough.test, schema test.

### Task 3: Plan checks for tasks
- `planShape(sql)` returns `reads_whole_table`, `uses_an_index` and `sorts`, using a DO block and a temp table. Its feedback says "the query's plan".
- `SqlTask.usesIndex` (read tasks only): once the rows match, EXPLAIN the learner's last statement. A Seq Scan gives "The rows are right, but Postgres still reads every row of T (a Seq Scan), so no index is used. Run EXPLAIN on your query to see the plan."
- Tests: check.test and probe-style tests.

### Task 4: CREATE INDEX walk
`PAGE_VIEWS` moves to content/sql/pageViews.ts. The walk:
- a scan reads 20,000 rows (meter);
- an index built in a data-change step;
- about 3 pages for one row (a predict, meter);
- the plan shows the Index Scan;
- the index doesn't help a filter on another column;
- a tiny table is read whole anyway (plan);
- a pattern indexing the column the app searches by.

### Task 5: Reading a query plan (new)
- The walk: EXPLAIN on a scan with a Filter; a join read bottom up; ANALYZE beside the estimates; stale estimates fixed by ANALYZE; Sort and Limit; EXPLAIN ANALYZE really runs a DELETE.
- Tasks: index it (planShape), no sort (planShape), and a third task chosen after exploring.

### Task 6: Composite indexes (new)
- The walk: (customer_id, viewed_at) serves customer alone, and both together; day alone reads the whole index (meter pages); column order.
- Tasks: planShape or usesIndex.

### Task 7: What an index costs (new)
- The walk: index sizes; inserting with more indexes touches more pages (meter); a function-wrapped column gets a Seq Scan; a range keeps the index; low selectivity.
- Tasks: usesIndex (sargable) and others.

### Task 8: Smoke, check, review, PR stacked on #146.
