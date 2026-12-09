# SQL walkthroughs, PR 1: engine and lesson 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** /sql lists 51 lessons in 10 modules, and lesson 1, "How an app talks to a database", opens with a working guided walkthrough (Database, Result and App panels; tags; callouts; a prediction; the requests scene) above its tasks.

**Architecture:** `packages/schema` gains the step types. `packages/sql` gains `runStep`, which works a step out from a clean shop by replaying earlier data changes inside one rollback, and returns the outcome, the replay and the scene. The PGlite worker answers a new `step` request. `apps/web/ui/sql` adds a `Walkthrough` above the existing task grid, reusing `ReplayStage` and `ResultTable`.

**Tech Stack:** PGlite 0.6, pgsql-ast-parser, Next.js 16, React 19, zod 4, Vitest, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md` (pins LLD §13 and the HLD's SQL expansion, with the calls made for PR 1).

## Global Constraints

- Every step's result comes from running SQL in PGlite; text that quotes a result is checked by `expect`.
- A walk has 6 to 12 steps; its first is a concept or query step; it has at least one predict and one watch-out step.
- Step titles ≤ 60 characters, callout text ≤ 90, at most 3 callouts per step, bodies 1 to 3 sentences of `**bold**`/`` `code` `` Markdown.
- The four shop tables' rows never change: existing tasks keep their answers.
- Lesson ids `sql-<slug>`; hook titles ≤ 40 characters; slugs as in the HLD's list of 51.
- Panels side by side from 960 px; below that, tabs. With reduced motion the replay shows its last frame.
- Commits end with the session trailer; PR bodies end with the generated-with lines.

## Review Focus

1. A watch-out step whose query fails on purpose → Result shows the plain error, Database shows the named tables, Next still works (Task 3 test `a failing step returns its error and a snapshot`).
2. The worker is restarted (a task run timed out) while the walkthrough waits for a step → the panel says so and offers "Try again", which works (Task 4 test `offers to try a step again after the worker restarts`).
3. `?step=` naming no step, or a broken escape like `%` → opens at step 1 (Task 4 test `opens at step 1 when the link names no step`).
4. Arrow keys pressed in the SQL editor or a task button → the walkthrough doesn't move (Task 4 test `leaves arrow keys to the editor`).
5. A phone-width screen → one panel at a time, starting on Result for query steps and Database for concept steps (Task 4 test `picks the first tab by the step's tag`).

---

### Task 1: The step schema

**Files:** Modify `packages/schema/src/sql.ts`; create `packages/schema/src/sql.test.ts`.

**Interfaces — Produces** (all exported from `@tintelix/schema`):
- `StepTag = "concept" | "query" | "predict" | "watch-out" | "data-change" | "pattern"`
- `SqlCallout = { on: { panel: "database" | "result"; table?: string; row?: number; column?: string }; text: string }`
- `AppView = { kind: "cards" | "list"; url: string; title: string; fields: { title: string; meta?: string; amount?: string; badge?: string } }`
- `SqlScene = { kind: "requests" }`
- `SqlStep = { id; tag; title; body; sql?; hl?: number[]; change?; tables?: string[]; expect?: { rows?: number; first?: unknown[]; error?: string; requests?: number }; predict?: { ask; options: string[] (2–4); answer: number; of: "rows" | "first" | "free"; why }; callouts?: SqlCallout[]; app?: AppView | null; scene?: SqlScene; summary }`
- `SqlLesson` gains `walk?: SqlStep[]`, `app?: AppView`; `explain` becomes optional, and a lesson needs `explain` or `walk`.

- [ ] Step 1: `sql.test.ts` builds a valid 6-step walk and asserts each rule rejects with a message naming the step: a concept step with `sql`; a query step without `sql`; a step with `sql` but neither `expect.rows` nor `expect.error`; a predict step without `predict`; `answer` outside the options; a data-change step without `change`; 5 or 13 steps; a first step tagged predict; no predict step; no watch-out step; a repeated step id; a 61-character title; a 91-character callout; 4 callouts; a lesson with neither `explain` nor `walk`.
- [ ] Step 2: `pnpm vitest run packages/schema/src/sql.test.ts` → FAIL (`SqlStep` not exported).
- [ ] Step 3: implement with zod `superRefine` on the walk array and on `SqlLesson`.
- [ ] Step 4: run → PASS; `pnpm vitest run content/sql` still passes (existing lessons all have `explain`).
- [ ] Step 5: commit `feat(schema): SQL walkthrough steps`.

### Task 2: The staff table

**Files:** Modify `packages/sql/src/seed.ts`, `packages/sql/src/tables.ts`, `packages/sql/src/seed.test.ts`.

**Interfaces — Produces:** table `staff (id serial PRIMARY KEY, name text NOT NULL, role text NOT NULL, manager_id integer REFERENCES staff(id))` with rows, in id order: Neha Kapoor, Founder, NULL; Raj Iyer, Head of Operations, 1; Sana Qureshi, Head of Engineering, 1; Kunal Shah, Warehouse Lead, 2; Anita Das, Support Lead, 2; Farhan Ali, Engineer, 3; Lily Thomas, Engineer, 3; Manoj Pillai, Packer, 4. `SHOP_TABLES` gains `staff` (blurb "The people who run the shop, each with a manager except the founder.").

- [ ] Step 1: tests: `staff` has 8 rows, exactly one with a NULL `manager_id`, and the longest chain from the founder is 4 people (a recursive query); a pin test that the md5 of each shop table's rows, ordered by key, is unchanged: customers `6c8cabd6e42ad44b2bf51ac4738bd264`, products `d0ca2c520ef591a6bb9d61e22986aab1`, orders `63bd7f76c4d992e491c4169ec647e409`, order_items `35e4f5c0d25af6498eb511bfcd0a0343` (green before and after, by design: it guards the promise).
- [ ] Step 2: run `pnpm vitest run packages/sql/src/seed.test.ts` → the staff tests FAIL, the pin passes.
- [ ] Step 3: append the `staff` DDL and inserts after the order inserts, with no draws from the seeded generator.
- [ ] Step 4: run → PASS, including `describes the same columns the database has`; run `pnpm vitest run content/sql` (DROP TABLE's verify lists relations).
- [ ] Step 5: commit `feat(sql): a staff table for self joins and recursive CTEs`.

### Task 3: `runStep` and the worker's `step` request

**Files:** Create `packages/sql/src/walk.ts`, `walk.test.ts`; modify `packages/sql/src/index.ts`, `apps/web/ui/sql/sql.worker.ts`, `apps/web/ui/sql/client.ts`, `apps/web/ui/sql/client.test.ts`.

**Interfaces — Consumes:** `SqlStep` (Task 1); `runInRollback`, `buildReplay`, `MAX_FRAME_ROWS`, `Replay`, `RunOutcome`, `Db` (existing).

**Interfaces — Produces:**
- `interface TableSnapshot { table: string; columns: string[]; rows: unknown[][]; total: number }`
- `type SceneRun = { kind: "requests"; sent: { sql: string; rows: number; ms: number }[] }`
- `interface StepRun { outcome: RunOutcome | null; replay: Replay | null; snapshot?: TableSnapshot[]; scene?: SceneRun }`
- `runStep(db: Db, walk: SqlStep[], i: number): Promise<StepRun>`
- `SqlClient.step(walk: SqlStep[], i: number): Promise<StepRun | { error: string }>` (worker op `"step"`, `replayMs` limit).

- [ ] Step 1: `walk.test.ts` on `openShop()` with a hand-made walk: a concept step returns `outcome: null`, no replay, and a snapshot of its `tables` (products: 15 rows); a query step returns 15 rows and a replay whose last frame has 15 rows; after a data-change step whose `change` inserts a product, its query and every later query see 16 rows, while steps before it still see 15; `a failing step returns its error and a snapshot` (`SELECT nmae FROM customers` → `ok: false`, message contains "There's no column called nmae", `replay: null`, snapshot of `customers`); a requests scene returns one send whose `rows` equals the outcome's row count; the shop is untouched afterwards (`SELECT count(*) FROM products` is 15).
- [ ] Step 2: run `pnpm vitest run packages/sql/src/walk.test.ts` → FAIL.
- [ ] Step 3: implement. Prelude = the `change` of every data-change step up to and including `i`, joined with `;\n`. Query: `runInRollback(db, prelude + sql)` and `buildReplay(db, prelude + sql)` only when the outcome is ok. Snapshots: inside `BEGIN … ROLLBACK` run the prelude, then `SELECT * FROM <t> LIMIT MAX_FRAME_ROWS` and `SELECT count(*)` for each table. Requests: one send of `sql`, its rows and `ms` from the outcome.
- [ ] Step 4: worker: `op: "step"` calls `runStep(shop, walk, i)`. Client: `step()` with the replay timeout; a failed reply returns `{ error: this.why(r) }`. `client.test.ts`: a fake worker answering `step` resolves to its data; one that times out resolves to `{ error: … "took longer" }`.
- [ ] Step 5: run both test files → PASS. Commit `feat(sql): runStep works out a walkthrough step from a clean shop`.

### Task 4: The walkthrough on the page

**Files:** Create `apps/web/ui/sql/Walkthrough.tsx`, `StepPanels.tsx`, `AppScreen.tsx`, `StepPredict.tsx`, `Requests.tsx`, `Walkthrough.test.tsx`, `AppScreen.test.tsx`; modify `ReplayStage` (`Replay.tsx`: optional `label`, `pins`), `ResultTable.tsx` (optional `pins: { n: number; column?: string; row?: number }[]`), `SqlLessonView.tsx`, `sql.css`.

**Interfaces — Consumes:** `SqlClient.step`, `StepRun`, `TableSnapshot` (Task 3); `SqlStep`, `AppView` (Task 1).

**Interfaces — Produces:**
- `Walkthrough({ lesson, client }: { lesson: SqlLesson; client: Pick<SqlClient, "step"> | null })`. Section `aria-labelledby` its heading "Walkthrough", with a "Skip to tasks" link to `#tasks`.
- `AppScreen({ view, result }: { view: AppView; result: { columns: string[]; rows: unknown[][] } })`.
- `StepPredict({ predict, chosen, onPick })`.
- `SqlLessonView` renders `Walkthrough` above `.sql-grid` when `lesson.walk` exists, and shows no `explain` section then. The tasks section gets `id="tasks"`.

- [ ] Step 1: `Walkthrough.test.tsx` with a fake client resolving canned `StepRun`s:
  - shows step 1 of N with its tag chip and title; Next and → move on, Back and ← move back;
  - `leaves arrow keys to the editor` (→ on a `.cm-content` element or a task button does nothing);
  - `opens at the step ?step= names, then drops it from the address`, and `opens at step 1 when the link names no step` (`?step=nope`, `?step=100%`);
  - a predict step covers Result and App until an option is picked, then shows `why`, and focus moves to the verdict;
  - callouts are listed with numbers, and the pinned column header in the Result table carries the same number;
  - `picks the first tab by the step's tag` (query → Result, concept → Database), and the tab buttons switch panels;
  - `offers to try a step again after the worker restarts` (the client returns `{ error }`, then data on retry);
  - the step title, and only it, sits in the polite live region; "Describe this step" opens the step's `summary`.
- [ ] Step 2: `AppScreen.test.tsx`: cards render `fields.title`, `meta`, `amount` (rupees, `₹2,499`) from named columns; more than 12 rows show 12 and "and N more"; a list renders one row per result row.
- [ ] Step 3: run both → FAIL.
- [ ] Step 4: implement. Panels: Database = `Requests` when the step has a requests scene, else `ReplayStage` (label "Database", `pins` for database-panel callouts, autoplay off with reduced motion) or the snapshot tables; Result = `ResultTable` with result pins, the plain error, or "N rows changed"; App = `AppScreen` from `step.app ?? lesson.app` (hidden when `null` or the step has no rows). Fetch step `i` and prefetch `i + 1`, caching runs by index.
- [ ] Step 5: run → PASS; run `pnpm vitest run apps/web/ui/sql` (existing view tests still pass).
- [ ] Step 6: commit `feat(sql): the guided walkthrough above a lesson's tasks`.

### Task 5: 51 lessons in 10 modules, and lesson 1

**Files:** Modify `content/sql/subject.ts`, `content/sql/sql.content.test.ts`, `content/sql/select/lesson.ts` (`buildsOn: ["sql-app-and-database"]`), `content/index.ts`; create `content/sql/app-and-database/lesson.ts`.

**Interfaces — Produces:** modules and slugs, in order: Reading rows (app-and-database, select, where, null, order-by, distinct, limit-offset) · Summarising (aggregates, group-by, having, case-when, dates, query-order) · Combining tables (inner-join, left-join, left-join-where, other-joins, row-explosion) · Subqueries and sets (subqueries, correlated-exists, cte, recursive-cte, set-operations) · Window functions (window-basics, row-number, rank, running-totals, lag-lead) · Changing data (insert, update, delete, upsert, transactions) · Defining tables (create-table, constraints, foreign-keys, alter-table, drop-table, truncate) · Indexes and performance (create-index, query-plan, composite-index, index-cost) · Databases in real apps (sql-injection, n-plus-one, two-users, live-schema) · Designing tables (normalization, many-to-many, choosing-keys, views). New stubs take the HLD's topics and builds-on.

- [ ] Step 1: content tests: the subject lists these 51 slugs in 10 modules; for every lesson with a walk, every step runs through `runStep`; real rows equal `expect.rows` and the first row equals `expect.first` (normalised); a failing step's message contains `expect.error`; a predict step of `rows` or `first` has its right option equal to the real count or first value; app `fields` and callout columns exist in what the step shows; callout rows exist; `expect.requests` equals the sends; each step runs within 500 ms.
- [ ] Step 2: run `pnpm vitest run content/sql` → FAIL (21 lessons; no lesson 1).
- [ ] Step 3: write the stubs and lesson 1. Lesson 1, `sql-app-and-database`, topic "How an app talks to a database", title "Ask, and the database answers", app view cards at `shop.tintelix.app/products`. Walk, 8 steps:
  1. concept: the app asks and the database answers (tables customers, products, orders, order_items);
  2. query with requests scene: `SELECT name, category, price FROM products` (15 rows, 1 request, cards);
  3. concept: rows and columns (table products; callout on `price`);
  4. query: `SELECT id, name, city FROM customers` (20 rows; callout on `id`: no two customers share it; list view);
  5. predict: order 1 points at customer 6, then `SELECT id, name FROM customers WHERE id = 6`: "How many customers have id 6?", options 0, 1, 2, answer 1, `of: "rows"`;
  6. watch-out: `SELECT nmae FROM customers` fails with "There's no column called nmae";
  7. data-change: insert a Desk Fan (Home, 1899, 30 in stock), then the step 2 query returns 16 rows;
  8. pattern: ask for what the page shows: `SELECT name, price FROM products WHERE category = 'Books'` (3 rows, first `["The Pragmatic Coder", "599.00"]` normalised).
  Tasks: every row of `staff` (8 rows); order 7's `customer_id` and `total` (customer 4, 6897); the name of the customer who placed order 7 (Ananya Iyer). Starters `SELECT * FROM products`, `SELECT * FROM orders`, `SELECT * FROM customers`. Cheatsheet: "Tables, rows and columns", "Keys", "One request, one answer". Mistake: a typo in a column name is an error, not an empty answer.
- [ ] Step 4: run → PASS; `pnpm typecheck`.
- [ ] Step 5: commit `feat(sql): 51 lessons in 10 modules, and lesson 1 with its walkthrough`.

### Task 6: Smoke flow, check and pull request

**Files:** Modify `apps/web/e2e/lesson_smoke.py`.

- [ ] Step 1: update `sql_subject` to "51 lessons in 10 modules" and "of 51 open"; add `sql_walkthrough`: open `/sql/app-and-database`, step 1 shows "1 of 8"; → reaches step 2 and the App panel shows 15 product cards; step 5's options cover the result until "1" is picked; step 6 shows the plain error; at 390 px wide the tabs switch panels; "Skip to tasks" lands on the tasks.
- [ ] Step 2: run the smoke flows against `pnpm dev` → PASS; screenshot desktop and phone.
- [ ] Step 3: `pnpm check` → PASS. Commit, push `sql-walk-engine`, open the PR.

## Per-lesson recipe (PRs 3 to 12)

For each lesson in the module: write its `walk` with an `expect` on every step and at least one predict and one watch-out step; for an existing lesson, move its `explain` paragraphs into concept steps and drop `explain`; write 3 to 5 tasks (new lessons) with starters that run and don't already pass; write the cheatsheet; add the slug's flow to `SQL_LESSONS` in the smoke file; run `pnpm vitest run content/sql`; open the lesson at 390 and 1280 px and step through it. Engine features a lesson needs (savepoints, parameters, `each`, report and form views, the other scenes) land in the first PR whose lesson uses them, with their own tests.
