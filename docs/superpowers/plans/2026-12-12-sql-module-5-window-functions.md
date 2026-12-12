# SQL walkthroughs, module 5: Window functions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 5 opens with a walkthrough. ROW_NUMBER gains one and a top-N task; OVER and PARTITION BY, RANK and DENSE_RANK, Running totals and moving averages, and LAG and LEAD are new.

**Architecture:** As modules 1–4; content only. The replay already has an OVER stage.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13, HLD's SQL expansion (lessons 24 to 28).

## Global Constraints

- Earlier modules' constraints hold: real results only; 6 to 12 steps with a predict and a watch-out; titles ≤ 60; callouts ≤ 90 and at most 3; every step with sql has `expect.rows` or `expect.error`; no `expect.first` or result callout on a row whose position a tie decides; no walk step passes one of its lesson's tasks; a lesson has 3 to 5 tasks.

## Review Focus

1. Ties: three products share 13 order lines, and five pairs of orders share a day → no step pins a row whose place a tie decides, and the text never claims a tie's order (Tasks 3–4).
2. RANGE frames by default: SUM … OVER (ORDER BY ordered_at) gives same-day orders the same running total → the walk shows it and fixes it with a tiebreaker (Task 4).
3. A window in WHERE, or its alias → the error steps quote the plain errors (Tasks 1–2).
4. LAG without PARTITION BY crosses from one customer to the next → the walk shows the wrong gap (Task 5).
5. Task checkers accept the equivalent forms (GROUP BY plus a join for a group total; a correlated subquery for LAG) and reject the slips each lesson warns about (checker tests in Task 6).

---

### Task 1: OVER and PARTITION BY, a new lesson — 7 steps, 4 tasks.
### Task 2: ROW_NUMBER walkthrough — 7 steps; `rank-ties` moves to lesson 26 and `running-total` to lesson 27; a `three-latest` task joins.
### Task 3: RANK and DENSE_RANK, a new lesson — 6 steps on order lines per product, 3 tasks (one moved).
### Task 4: Running totals and moving averages, a new lesson — 6 steps, 3 tasks (`running-total` becomes a per-customer total, since its old answer is the walk's fix).
### Task 5: LAG and LEAD, a new lesson — 7 steps, 3 tasks.
### Task 6: Checker tests, smoke, check, review, pull request — stacked on #143.
