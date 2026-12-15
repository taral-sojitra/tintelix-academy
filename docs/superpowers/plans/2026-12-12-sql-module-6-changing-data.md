# SQL walkthroughs, module 6: Changing data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson in module 6 opens with a walkthrough. INSERT (extended with INSERT … SELECT and RETURNING), UPDATE and DELETE gain one; Upserts and Transactions are new.

**Architecture:** As modules 1–5, plus the three engine pieces the LLD assigns here: **savepoints** (runInRollback turns a learner's BEGIN, COMMIT and ROLLBACK into a savepoint inside the outer rollback), the **lanes** scene (two named lanes of statements, played in turn on the one connection), and the App panel's **form** view.

**Tech Stack:** as PR 1.

**Spec:** `docs/superpowers/specs/2026-12-07-sql-walkthroughs-design.md`, LLD §13 (Transactions, Scenes: lanes, AppView form), HLD lessons 29 to 33.

## Global Constraints

- Earlier modules' constraints hold (6 to 12 steps with a predict and a watch-out; checked expectations; no walk step passes a task; 3 to 5 tasks).
- Savepoints are on for every walk step, and for the tasks of a lesson with `transactions: true`; other lessons keep refusing transaction control (LLD).
- Whatever the learner runs, the outer rollback restores the shop.

## Review Focus

1. A learner's ROLLBACK TO SAVEPOINT x, or their own SAVEPOINT, must not be rewritten as if it were a bare ROLLBACK (Task 1 test).
2. An error after BEGIN → the outcome says the transaction was rolled back, and a verify query afterwards still runs (Task 1 test).
3. COMMIT or ROLLBACK with no transaction open, and a second BEGIN while one is open → plain messages, no crash (Task 1 tests).
4. A lanes scene whose statement fails → that lane's transaction rolls back, later statements still run, and the panel shows the error in its lane (Task 2 tests).
5. A form view over a result with no rows → it says nothing came back, rather than an empty form (Task 3 test).

---

### Task 1: Savepoints

`packages/sql/src/run.ts`: `runInRollback(db, sql, after?, { savepoints })`. With savepoints, statements run one at a time; BEGIN/START → `SAVEPOINT learner`, COMMIT/END → `RELEASE SAVEPOINT learner`, ROLLBACK/ABORT (not `ROLLBACK TO`) → `ROLLBACK TO SAVEPOINT learner` then release. An error inside an open transaction rolls back to the savepoint and says so; a second BEGIN gets a plain error; COMMIT or ROLLBACK with none open is skipped, as Postgres only warns. `checkSqlTask` takes the same option; `runStep` always passes it; the worker passes the lesson's `transactions` flag. Tests first.

### Task 2: The lanes scene

Schema `{ kind: "lanes", names: [a, b], statements: { lane, sql, note, waitsFor? }[] }`, rules: a statement in each lane, waitsFor points back. `runStep` plays the statements after the prelude and before the step's sql, each lane's BEGIN on its own savepoint, so the Result panel shows the state the lanes left. New `Lanes.tsx` draws two columns, each statement's outcome in its lane, a waiting marker, and the line that the lanes are played in turn on one connection. Tests first.

### Task 3: The form view

`AppView.kind` gains `"form"`: the first row's columns as labelled fields under the title, or "Nothing came back." Tests first.

### Task 4: INSERT, UPDATE and DELETE walkthroughs

INSERT gains INSERT … SELECT and RETURNING (into a form view); UPDATE and DELETE show the WHERE-less statement's reach. Tasks gain one INSERT … RETURNING task. Content checks pass.

### Task 5: Upserts and Transactions, new lessons

Upserts: the unique email, DO NOTHING, DO UPDATE with EXCLUDED, RETURNING. Transactions (`transactions: true`): an order's three writes; a failing item leaves half an order without a transaction, and nothing with one (lanes); COMMIT and ROLLBACK. Tasks use BEGIN … COMMIT.

### Task 6: Smoke, check, review, pull request — stacked on #144.
