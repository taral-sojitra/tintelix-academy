# SQL module 10, Designing tables: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 48–51 (Normalization, One-to-many and many-to-many, Choosing keys, Views and materialized views), all new, with walkthroughs; every SQL lesson now has a walk, so `walk` becomes required and `explain` goes.

**Architecture:**
- **Walk required.** `SqlLesson.walk` is required (6–12 steps as before); `explain`, its superRefine rule, the `.sql-explain` section in SqlLessonView and the test standing in for an explain-only lesson are removed. Code that guarded `lesson.walk` drops the guard.
- **Lesson setup tables.** Normalization's `setup` builds `order_sheet` (the customer copied onto every order) with one drifted row; Choosing keys' `setup` builds `cart_lines` with duplicate pairs; Views' `setup` builds a stale materialized view `category_sales`. Setup is committed once per page, as for page_views; nothing in it runs ANALYZE.
- **23503 on a key change.** Postgres words a refused UPDATE of a referenced key the same as a DELETE ("update or delete on table …"); the plain message says "removing or changing" instead of "removing".
- **Verifying views.** Define tasks that ask for a view or a materialized view verify its rows and its `pg_class.relkind`, so a table with the same rows is turned away.

**Tech Stack:** TypeScript, Zod 4, PGlite 0.6 (PostgreSQL 19), React 19, Vitest, Playwright smoke.

**Spec:** docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md ("Module 10's makes `walk` required and removes `explain`"); LLD §13; HLD lessons 48–51 and the module line "Normalization; one-to-many and many-to-many; choosing keys; when to denormalize".

## Global Constraints

- Walk rules: 6–12 steps; at least one predict and one watch-out; titles ≤ 60 characters, callouts ≤ 90, at most 3 per step. Lessons: 3–5 tasks; titles ≤ 40 characters.
- HLD 48: "A city copied onto every order goes stale when the customer moves; one fact in one place fixes it."
- HLD 49: "Each order points to one customer; orders and products meet through order_items."
- HLD 50: "Natural keys that change (an email) against surrogate ids; serial against UUID; the two-column key of order_items."
- HLD 51: "A view saves a query; a materialized view saves its result for a slow report, and REFRESH updates it; when copying data is worth it."
- No walk step's SQL passes a task; every starter runs and doesn't pass; every solution passes; every number in lesson text comes from a real run that no visit order can change. A random value (a UUID) is never quoted.
- Each step runs within 500 ms of CPU time (the content check).

## Review Focus

1. A define task asking for a view is answered with `CREATE TABLE … AS` (same rows): turned away, saying it isn't a view.
2. A many-to-many table answered with a surrogate id plus `UNIQUE (a, b)` and NOT NULL behaves the same as a two-column primary key, so it passes; without NOT NULL it lets a half-empty pair in, so it fails.
3. Refreshing the stale materialized view by dropping and re-creating it gives the same rows: it passes.
4. The 23503 text reads right for both a DELETE and a key-changing UPDATE.
5. A lesson page with `setup` still runs every step and task after the walk's changes (nothing in setup is undone by a step's rollback).

---

### Task 1: walk required, explain removed

**Files:** `packages/schema/src/sql.ts`, `packages/schema/src/sql.test.ts`, `apps/web/ui/sql/SqlLessonView.tsx`, `apps/web/ui/sql/SqlLessonView.walk.test.tsx`, callers that guard `lesson.walk`.

- [ ] Test: `SqlLesson.safeParse` of a lesson without `walk` fails; one with `explain` and no `walk` fails. Watch it fail.
- [ ] `walk: z.array(SqlStep)` (required); remove `explain` and the "needs explain or a walk" rule. Remove the `.sql-explain` section and its stand-in test; render the Walkthrough unconditionally. Drop `!`/`?.` guards on `walk`.
- [ ] `pnpm vitest run packages/schema apps/web/ui/sql content` passes; `(cd apps/web && npx tsc --noEmit -p .)` clean. Commit.

### Task 2: 23503 for a key change

- [ ] Test in errors.test.ts: `update or delete on table "customers" violates foreign key constraint "newsletter_email_fkey" on table "newsletter"` → "Rows in newsletter still point at the customers rows you're removing or changing, so Postgres refuses. Change or delete those rows first." Watch it fail; update the rule and any lesson `expect.error` that quoted the old words. Commit.

### Task 3: Normalization (`normalization`)

Setup: `order_sheet (order_id, ordered_at, customer, email, city, total)` from orders ⋈ customers (60 rows), then one of Vihaan Rao's rows set to Mysuru (drift).
Walk: the sheet (Kabir's city written 7 times); Kabir moves, one row updated → two cities (watch-out); predict how many rows a move must change (7); customers with no orders have no row (15 of 20 on the sheet); the normalized join; one UPDATE of customers and every order sees it; `order_items.unit_price` as a copy on purpose (a later price change leaves the price paid).
Tasks: extract the sheet's customers into a table (define); record Diya's move in the normalized tables (change, starter updates the sheet); find customers whose rows disagree on the city (read).

### Task 4: One-to-many and many-to-many (`many-to-many`)

Walk: one customer, many orders (the link on the many side); the comma-list column that LIKE misreads (watch-out); order_items as the table between; an order's products; predict the orders holding one product; customers who bought a product through three joins; facts about the pair (quantity, unit_price) live on the table between.
Tasks: customers who bought the Yoga Mat, once each (read); tags and product_tags (define, probes); orders with more than three different products (read).

### Task 5: Choosing keys (`choosing-keys`)

Setup: `cart_lines (customer_id, product_id, added_on)` with two duplicate pairs.
Walk: customers' two candidate keys; an email as a key refuses a change of email (watch-out, 23503); the same link by customer_id survives it; serial ids (the next order is 61, readable and guessable); predict a uuid's size (16 bytes against 4); `gen_random_uuid()`; order_items' two-column key refuses a repeated pair.
Tasks: a wishlist with a two-column key (define, probes); a sessions table keyed by a generated uuid (define, probes); the cart_lines pairs a two-column key would refuse (read).

### Task 6: Views and materialized views (`views`)

Setup: materialized view `category_sales` (units and sales by category), then one new order line so it is stale.
Walk: a repeated join; CREATE VIEW and query it; its plan still joins (plan scene); predict a view after a new order (it's live); CREATE MATERIALIZED VIEW; a new order it doesn't show (watch-out); REFRESH; when a copy is worth it (REFRESH's lock, CONCURRENTLY needs a unique index).
Tasks: save a query as a view (define: rows + relkind v); refresh category_sales (change); a materialized view of top customers (define: rows + relkind m).

### Task 7: Smoke, check, review, pull request

- [ ] SQL_LESSONS entries for the four lessons; a module 10 smoke check (a setup table on a page, the stale materialized view, the plan of a view).
- [ ] `pnpm check`; smoke; fresh review (opus) with this plan's Review Focus; one fix pass; PR to main.
