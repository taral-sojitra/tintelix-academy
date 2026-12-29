# Practice task cards, PR 1 (task cards and SQL) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SQL tasks a learner has solved come back as Practice cards, solved again in the lesson's own database.

**Architecture:**
- Practice's index gains the SQL tasks. Its new-card pool merges bank questions on reached steps with solved tasks, in site order, under one daily limit.
- A `task:` card renders `SqlTaskCard`. It takes a `SqlClient` from the session's engine cache (one client per lesson, built with that lesson's setup and transactions, stopped when the session ends) and reports right or wrong itself.
- The SQL page learns `?task=`.

**Tech Stack:** Next.js 16, React 19, TypeScript, idb, Vitest with jsdom, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-29-practice-task-cards-design.md`

## Global Constraints

- **Card ids:** `task:<lessonId>/<taskId>`, at level 2.
- **Unlock:** the task's id is in the pref `sql-tasks:<lessonId>`.
- **New-card limit:** questions and tasks share it (`NEW_PER_DAY` = 10). Site order: a lesson's tasks follow its walkthrough questions.
- **Marking:** passing without "Show the solution" is right. "Show the solution" is wrong. Failed runs and "Show hint" don't count. The attempt's answer is the final query text.
- **Copy:** plain English, no em or en dashes.
- **Commits:**
  - Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.
  - Commits are unsigned.

## Review Focus

1. **A solved id whose task or lesson is gone** (renamed content): it is never offered, and never counted as due. Tested in Task 1.
2. **The database fails to start, or a run times out, inside a card:** the card says so, the learner can still end or move on, and nothing is marked. Tested in Task 2.
3. **Leaving a session while the database is still starting:** every client the session made is stopped. Tested in Task 2.
4. **A lesson with its own setup or transaction control** (for example `sql-limit-offset`'s page_views, or the transactions lesson): the card's client gets that setup. Tested in Task 2.
5. **A phone-width card:** the prompt, editor, Run, feedback and result all fit 390 px with no sideways scroll except inside the result table. Checked by screenshots in Task 4.

---

### Task 1: Solved tasks join the deck

**Files:**
- `packages/store/src/index.ts` (+ its test)
- `packages/practice/src/due.ts` (+ `practice.test.ts`)
- `apps/web/ui/practice/due.ts`
- `apps/web/ui/practice/data.ts`
- Tests: `apps/web/ui/practice/data.test.ts`, `apps/web/ui/practice/DueCard.test.tsx`

**Interfaces:**
- **Produces:**
  - `Store.getPrefs<T>(keys: string[], fallback: T): Promise<T[]>`, one transaction.
  - `pickNew(items, seen, reached, introduced, limit?, cardOf?)`, where `cardOf` defaults to ``(q) => `q:${q.id}` ``.
  - `PracticeIndex` gains:
    - `tasks: { id: string; lesson: string; pref: string; task: string }[]`, where `id` is the card id;
    - `fresh: { card: string; lesson: string; at: number; pref?: string; task?: string }[]`, every question and task in site order, where a task's `at` is `steps.length + its index`.
    - `cards` also lists task ids.
  - `freshCards(index, seen, furthest, solved: ReadonlyMap<string, readonly string[]>, introduced): string[]`, returning card ids.
  - `CardContent` gains `{ kind: "task"; task: TaskCardContent }`, where `TaskCardContent = { subject: "sql"; lessonId: string; slug: string; title: string; task: SqlTask; setup?: string; transactions?: boolean }`.
  - `taskLink(lessonId, taskId): string`, giving `/sql/<slug>?task=<taskId>`.
  - `answerCard(store, card, answer, ms, now, countNew?, correct?)`: `correct` is required for task cards. A first answer counts as new for tasks too.

- [ ] **Step 1: Write the failing tests:**
  - **Store:** "reads several prefs at once, with the fallback for missing ones".
  - **practice.test:** "pickNew counts a card as seen by the id cardOf gives".
  - **data.test:**
    - "offers a solved SQL task as a new card once it's solved, in site order after its lesson's questions". Seed the pref `sql-tasks:sql-select` = [first task id], then expect `fresh` to include `task:sql-select/<id>` and no unsolved task.
    - "shares the daily new limit between questions and tasks".
    - "never offers a solved id whose task no longer exists". Seed the pref with `["gone"]`.
    - "makes a task card that links to the lesson's task". `toSessionCard("task:sql-select/<id>")` has kind task, level 2, and an href ending in `?task=<id>`.
    - "takes a task card's mark from the card, and counts its first answer as new".
    - "adds a lesson's unseen solved tasks to its topic's session".
  - **DueCard.test:** "counts solved tasks as due".
- [ ] **Step 2: Run** `pnpm vitest run packages/store packages/practice apps/web/ui/practice`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.** Build `tasks` and `fresh` from `sqlLessons` in `practiceIndex()`. `loadPractice` and `countDue` read the solved lists with one `getPrefs` and use `freshCards`. `isRight` is unchanged for questions and predictions.
- [ ] **Step 4: Run** the tests again, then `pnpm vitest run apps/web`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): solved SQL tasks join the deck as cards`

### Task 2: The SQL task card

**Files:**
- Create: `apps/web/ui/practice/SqlTaskCard.tsx` and `apps/web/ui/practice/engines.ts`
- Modify:
  - `apps/web/ui/practice/ReviewSession.tsx`
  - `apps/web/ui/practice/PracticeView.tsx`
  - `apps/web/ui/sql/client.ts`: move `workerClient` here and export it
  - `apps/web/ui/sql/SqlLessonView.tsx`: import it
  - `apps/web/ui/practice/practice.css`
- Tests: `apps/web/ui/practice/SqlTaskCard.test.tsx` and `apps/web/ui/practice/ReviewSession.test.tsx`

**Interfaces:**
- **Consumes:** Task 1's `TaskCardContent` and `answerCard(..., correct)`.
- **Produces:**
  - `Engines` (from `engines.ts`): `{ sql(content: TaskCardContent): SqlClient; dispose(): void }`, built by `makeEngines(makeSql: () => SqlClient)`. It keeps one client per lesson id and calls `setSetup` and `setTransactions` once.
  - `SqlTaskCard({ content, engines, result, onResult })`, where `onResult(correct: boolean, answer: string)`.
  - `ReviewSession` gains an optional `makeSqlClient`.

- [ ] **Step 1: Write the failing tests** with the fake client pattern from `SqlLessonView.test.tsx`, and `QueryEditor` mocked as a textarea:
  - "shows the task with its starter and a loading line until the database is ready".
  - "shows the lesson's feedback on a wrong run without marking the card". `check` returns feedback with ok false, and `onResult` is not called.
  - "marks the card right when a run passes, then shows the solution".
  - "puts the solution in and marks the card wrong on Show the solution".
  - "shows the hint without marking".
  - "says the database couldn't start, and leaves the card unmarked". `check` returns `{ feedback: { ok: false, kind: "error", message } }` from a boot failure, and the message shows.
  - "builds the card's client with its lesson's setup and transactions" (Review Focus 4).
  - **ReviewSession:**
    - "runs a SQL task card and records the card's own mark", using `makeSqlClient`; the attempt is stored with `correct`.
    - "links a task card to the lesson task".
    - "stops every database it started when the session ends or unmounts" (Review Focus 3).
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/practice`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement:**
  - **`SqlTaskCard`:**
    - shows the prompt (`Md`), `QueryEditor` with the starter, and Run (Ctrl+Enter);
    - a status line while it waits;
    - after each run, `FeedbackCard` without `onNext`, plus `ResultTable` when the run returned rows;
    - Show hint, and Show the solution;
    - once marked, a verdict line and the solution in a code block.
  - **`ReviewSession`:**
    - renders `SqlTaskCard` for task cards, with a `useRef` engine cache that is disposed on unmount and when the session ends;
    - its answer for task cards takes `correct` from the card;
    - the link reads "Go to the lesson task" for a task card.
  - **`PracticeView`** passes nothing new: the default is `workerClient`.
- [ ] **Step 4: Run** the tests, then `pnpm vitest run apps/web`, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): solve SQL task cards in the lesson's database`

### Task 3: The SQL page opens at `?task=`

**Files:** `apps/web/ui/sql/SqlLessonView.tsx`, `apps/web/ui/sql/SqlLessonView.store.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - "opens the task a ?task= link names, even when saved progress would pick another": set `window.history` to `?task=<third id>`, release `[first id]`, and expect "Task 3 of N".
  - "drops ?task= from the address once it has opened its task".
  - "ignores a ?task= that names no task".
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/sql`. Expected: FAIL (2), and the "ignores" test passes.
- [ ] **Step 3: Implement.**
  - On mount, read `?task=`; when it names a task, set `current` to it and mark `acted`.
  - Drop the parameter with `history.replaceState`.
  - Scroll the tasks section into view.
- [ ] **Step 4: Run** the SQL tests 3 times. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sql): ?task= opens a lesson at that task`

### Task 4: Smoke, screenshots and checks

**Files:** `apps/web/e2e/lesson_smoke.py`

- [ ] **Step 1: Add `sql_task_cards_flow`.**
  - On `/sql/select`, put task 1's solution in and run it, so it's solved.
  - Open `/practice` and start a review until the card for that task shows ("Task" and its prompt).
  - Run a wrong query and see the feedback, unmarked.
  - Run the solution and see it marked right.
  - Follow "Go to the lesson task" to `/sql/select`, with task 1 showing.
  - Show it fails with the lesson's tasks left out of the index, then passes.
- [ ] **Step 2: Run the checks.**
  - Full vitest, lint, typecheck, `pnpm build` in apps/web, and the light-page script.
  - Smoke flows: `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `walk_reached_waits`, `sql_practice_flow`, `sql_lessons`, `dsa_questions_flow`, `api_tasks` and `sql_task_cards_flow`.
  - Screenshots of a SQL task card at 1440×900 and 390×844 (Review Focus 5).
  - Expected: all clean.
- [ ] **Step 3: Commit** `test(e2e): solved SQL tasks come back as Practice cards`
